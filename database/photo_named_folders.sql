-- Upgrade the deployed photo form without changing existing pictures or reservations.
begin;
alter table field_reporting.photo_submissions add column destinations jsonb;
create function field_reporting.photo_path_segment(value text)
returns text language sql immutable strict set search_path='pg_catalog' as $f$
 select string_agg(case when b between 65 and 90 or b between 97 and 122 or b between 48 and 57 or b in (45,46,95,126)
   then chr(b) else '%'||upper(lpad(to_hex(b),2,'0')) end,'' order by i)
 from (select i,get_byte(convert_to(value,'UTF8'),i) b from generate_series(0,octet_length(convert_to(value,'UTF8'))-1) i) bytes;
$f$;
revoke all on function field_reporting.photo_path_segment(text) from public,anon,authenticated;


create or replace function field_reporting.prepare_photos(p_request_id uuid,p_details jsonb,p_photos jsonb)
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

commit;
