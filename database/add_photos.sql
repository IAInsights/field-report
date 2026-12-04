-- One-time installation of the independent photo form. No report/session dependency.
begin;
create table field_reporting.photo_submissions (
 request_id uuid primary key, user_id uuid not null references auth.users(id),
 details jsonb not null, photos jsonb not null, destinations jsonb, result jsonb,
 created_at timestamptz not null default now()
);
alter table field_reporting.photo_submissions enable row level security;
revoke all on field_reporting.photo_submissions from public,anon,authenticated;

create function field_reporting.check_photo_account()
returns void language plpgsql security definer set search_path='pg_catalog' as $f$
begin
 if auth.uid() is null or not exists(select from field_reporting.eligible_accounts where user_id=auth.uid()) then
   raise exception using errcode='42501',message='Compte actif et confirmé requis.';
 end if;
end $f$;
revoke all on function field_reporting.check_photo_account() from public,anon,authenticated;

create function field_reporting.photo_context()
returns jsonb language plpgsql security definer set search_path='pg_catalog' as $f$
begin
 perform field_reporting.check_photo_account();
 return jsonb_build_object(
  'stores',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',store) order by lower(store),id),'[]')
    from public."GI_stores" where visible is true),
  'brands',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',brand) order by lower(brand),id),'[]')
    from public."GI_brands" where visible is true and guid is not null));
end $f$;
revoke all on function field_reporting.photo_context() from public,anon,authenticated;
create function public.field_photo_context()
returns jsonb language sql security invoker set search_path='' as $f$ select field_reporting.photo_context(); $f$;
revoke all on function public.field_photo_context() from public,anon,authenticated;
grant execute on function public.field_photo_context(),field_reporting.photo_context() to authenticated;

-- Encode UTF-8 names as a single URL segment (including spaces, accents and /).
create function field_reporting.photo_path_segment(value text)
returns text language sql immutable strict set search_path='pg_catalog' as $f$
 select string_agg(case when b between 65 and 90 or b between 97 and 122 or b between 48 and 57 or b in (45,46,95,126)
   then chr(b) else '%'||upper(lpad(to_hex(b),2,'0')) end,'' order by i)
 from (select i,get_byte(convert_to(value,'UTF8'),i) b from generate_series(0,octet_length(convert_to(value,'UTF8'))-1) i) bytes;
$f$;
revoke all on function field_reporting.photo_path_segment(text) from public,anon,authenticated;

create function field_reporting.prepare_photos(p_request_id uuid,p_details jsonb,p_photos jsonb)
returns jsonb language plpgsql security definer set search_path='pg_catalog' as $f$
declare previous field_reporting.photo_submissions; p record; picture_date date; brand_name text; store_name text; destinations jsonb;
begin
 perform field_reporting.check_photo_account();
 if p_request_id is null or jsonb_typeof(p_details) is distinct from 'object'
   or octet_length(p_details::text)>1000 or jsonb_typeof(p_photos) is distinct from 'array'
   or octet_length(p_photos::text)>12000 then raise exception 'Envoi invalide.';end if;
 if not(p_details ?& array['date','store_id','brand_id'])
   or (p_details-array['date','store_id','brand_id'])<>'{}'::jsonb
   or jsonb_typeof(p_details->'date') is distinct from 'string'
   or (p_details->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   or jsonb_typeof(p_details->'store_id') is distinct from 'number'
   or jsonb_typeof(p_details->'brand_id') is distinct from 'number' then raise exception 'Date, boutique et marque requises.';end if;
 picture_date:=(p_details->>'date')::date;
 if not exists(select from public."GI_stores" where id=(p_details->>'store_id')::bigint and visible is true)
  or not exists(select from public."GI_brands" where id=(p_details->>'brand_id')::bigint and visible is true and guid is not null) then
   raise exception using errcode='42501',message='Boutique ou marque indisponible.';
 end if;
 if jsonb_array_length(p_photos) not between 1 and 5 then raise exception 'Choisis entre une et cinq photos.';end if;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(p_photos) x)<>jsonb_array_length(p_photos) then raise exception 'Références photo invalides.';end if;
 for p in select * from jsonb_to_recordset(p_photos) as x(id uuid,brand_id bigint,name text,mime text,size integer,sha256 text,label text) loop
   if p.id is null or p.brand_id is distinct from (p_details->>'brand_id')::bigint
    or coalesce(length(p.name),0) not between 1 and 200
    or p.mime is null or p.mime not in ('image/jpeg','image/png','image/webp')
    or p.size is null or p.size not between 1 and 5242880
    or p.sha256 is null or p.sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(length(btrim(p.label)),0) not between 1 and 200 then raise exception 'Vérifie les photos, la marque et les légendes.';end if;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended('field-photo:'||p_request_id::text,0));
 select * into previous from field_reporting.photo_submissions where request_id=p_request_id;
 if found then
   if previous.user_id<>auth.uid() or previous.details<>p_details or previous.photos<>p_photos then raise exception 'Référence déjà utilisée avec un autre envoi.';end if;
 else
   if exists(select from jsonb_array_elements(p_photos) x where x->>'label' not in ('Stand','Promoter','Competiton','Backwall','Gondola','Other')) then
     raise exception 'Choisis une légende dans la liste.';
   end if;
   -- Named paths use the picture UUID: never allow another request to overwrite it.
   for p in select * from jsonb_to_recordset(p_photos) as x(id uuid) order by id loop
     perform pg_advisory_xact_lock(hashtextextended('field-photo-object:'||p.id::text,0));
     if exists(select from public.pictures where lower(guid)=p.id::text)
       or exists(select from field_reporting.photo_submissions reserved
         cross join lateral jsonb_to_recordset(reserved.photos) as x(id uuid) where x.id=p.id) then
       raise exception 'Cette référence photo est déjà utilisée. Sélectionne de nouveau la photo.';
     end if;
   end loop;
   select brand into strict brand_name from public."GI_brands" where id=(p_details->>'brand_id')::bigint;
   select store into strict store_name from public."GI_stores" where id=(p_details->>'store_id')::bigint;
   if coalesce(length(btrim(brand_name)),0)=0 or coalesce(length(btrim(store_name)),0)=0 then raise exception 'Nom de marque ou de boutique manquant.';end if;
   select jsonb_agg(x||jsonb_build_object('brand_name',brand_name,'store_name',store_name,
     'url','https://stpublicclient.blob.core.windows.net/photo/Globe%20TR/Gallerypictures/'||
       field_reporting.photo_path_segment(brand_name)||'/'||field_reporting.photo_path_segment(store_name)||'/'||(x->>'id')::uuid||'.'||
       case x->>'mime' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' else 'webp' end)) into destinations
   from jsonb_array_elements(p_photos) x;
   insert into field_reporting.photo_submissions(request_id,user_id,details,photos,destinations) values(p_request_id,auth.uid(),p_details,p_photos,destinations);
 end if;
 -- Existing reservations retain their original destination across catalogue renames.
 -- Pre-upgrade reservations without a snapshot keep the legacy ID-based path.
 return jsonb_build_object('result',previous.result,'photos',coalesce(previous.destinations,destinations,(
  select jsonb_agg(x||jsonb_build_object('url','https://stpublicclient.blob.core.windows.net/photo/Globe%20TR/Gallerypictures/FieldReport/'||
    (p_details->>'brand_id')::bigint||'/'||(p_details->>'store_id')::bigint||'/'||p_request_id::text||'/'||(x->>'id')::uuid||'.'||
    case x->>'mime' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' else 'webp' end))
  from jsonb_array_elements(p_photos) x)));
end $f$;
revoke all on function field_reporting.prepare_photos(uuid,jsonb,jsonb) from public,anon,authenticated;
create function public.prepare_field_report_photos(p_request_id uuid,p_details jsonb,p_photos jsonb)
returns jsonb language sql security invoker set search_path='' as $f$
 select field_reporting.prepare_photos(p_request_id,p_details,p_photos); $f$;
revoke all on function public.prepare_field_report_photos(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.prepare_field_report_photos(uuid,jsonb,jsonb),field_reporting.prepare_photos(uuid,jsonb,jsonb) to authenticated;

create function field_reporting.finish_photos(p_request_id uuid,p_user_id uuid)
returns jsonb language plpgsql security definer set search_path='pg_catalog' as $f$
declare pending field_reporting.photo_submissions; prepared jsonb; p record;
 picture_id bigint; pictures jsonb:='[]'; sequence_name regclass; selected_brand_guid uuid;
begin
 select * into pending from field_reporting.photo_submissions where request_id=p_request_id and user_id=p_user_id;
 if not found then raise exception 'Envoi non préparé.';end if;
 perform set_config('request.jwt.claim.sub',p_user_id::text,true);
 prepared:=field_reporting.prepare_photos(p_request_id,pending.details,pending.photos);
 select * into pending from field_reporting.photo_submissions where request_id=p_request_id for update;
 if pending.result is not null then return pending.result;end if;
 select guid into strict selected_brand_guid from public."GI_brands" where id=(pending.details->>'brand_id')::bigint;
 -- Historical picture imports may leave the identity behind max(id).
 lock table public.pictures in share row exclusive mode;
 sequence_name:=pg_get_serial_sequence('public.pictures','id')::regclass;
 perform setval(sequence_name,greatest(coalesce((select max(id) from public.pictures),1),coalesce(pg_sequence_last_value(sequence_name),1)));
 for p in select * from jsonb_to_recordset(prepared->'photos') as x(id uuid,brand_id bigint,name text,mime text,size integer,sha256 text,label text,url text) loop
   insert into public.pictures(guid,brand_id,brand_guid,store_id,date,label,url,ext,labeljson)
   values(p.id::text,p.brand_id,selected_brand_guid,(pending.details->>'store_id')::bigint,(pending.details->>'date')::date,p.label,p.url,
    case p.mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' else 'webp' end,
    jsonb_build_object('source','field-report-photos','uploaded_by',p_user_id,'request_id',p_request_id,
      'original_name',p.name,'content_type',p.mime,'size_bytes',p.size,'sha256',p.sha256)) returning id into picture_id;
   pictures:=pictures||jsonb_build_array(jsonb_build_object('id',picture_id,'url',p.url,'label',p.label,'brand_id',p.brand_id));
 end loop;
 update field_reporting.photo_submissions set result=jsonb_build_object('pictures',pictures) where request_id=p_request_id returning result into prepared;
 return prepared;
end $f$;
revoke all on function field_reporting.finish_photos(uuid,uuid) from public,anon,authenticated;
create function public.finish_field_report_photos(p_request_id uuid,p_user_id uuid)
returns jsonb language sql security invoker set search_path='' as $f$ select field_reporting.finish_photos(p_request_id,p_user_id); $f$;
revoke all on function public.finish_field_report_photos(uuid,uuid) from public,anon,authenticated;
grant usage on schema field_reporting to service_role;
grant execute on function public.finish_field_report_photos(uuid,uuid),field_reporting.finish_photos(uuid,uuid) to service_role;
commit;
