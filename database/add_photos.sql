-- Install on a development database with the existing Field Report schema first.
-- No existing report, picture, policy or Azure object is changed by this script.
begin;

create table field_reporting.photo_submissions (
 request_id uuid primary key,
 user_id uuid not null references auth.users(id),
 session_id uuid references field_reporting.field_report_sessions(id) on delete set null,
 visit jsonb not null, photos jsonb not null, result jsonb,
 created_at timestamptz not null default now()
);
alter table field_reporting.photo_submissions enable row level security;
revoke all on field_reporting.photo_submissions from public,anon,authenticated;

-- A photo belongs to an actual GI point and campaign in the session snapshot.
-- IDs, never browser-supplied folder names, form the Azure path.
create function field_reporting.photo_choices(s field_reporting.field_report_sessions)
returns table(store_id bigint,store_label text,brand_id bigint,brand_label text,brand_guid uuid)
language sql stable set search_path='pg_catalog' as $f$
 with points as (
   select s.gi_store_id as id where s.gi_store_id is not null
   union select (x->>'gi_store_id')::bigint
   from jsonb_array_elements(coalesce(s.day_plan->'locations','[]')) x
 ), campaigns as (
   select p.id as store_id,(x->>'campaign_id')::bigint as campaign_id
   from points p cross join lateral jsonb_array_elements(coalesce(s.day_plan->'segments','[]')) x
   where (x->>'gi_store_id')::bigint=p.id
   union
   select p.id,coalesce(s.assignment_campaign_id,g.campaign_id,c.id)
   from points p join field_reporting.field_report_versions v on (v.report_id,v.version)=(s.report_id,s.version)
   left join public."GI_ScheduleV2" g on g.id=s.shift_id
   left join public."GI_campaigns" c on c.id=any(field_reporting.campaign_ids(v.config))
   where s.day_plan is null
 )
 select distinct p.id,p.store::text,b.id,b.brand::text,b.guid
 from campaigns c join public."GI_stores" p on p.id=c.store_id
 join public."GI_campaigns" campaign on campaign.id=c.campaign_id
 join public."GI_brands" b on b.id=campaign.brand_id
 where b.guid is not null
$f$;
revoke all on function field_reporting.photo_choices(field_reporting.field_report_sessions) from public,anon,authenticated;

create function field_reporting.photo_session(sid uuid)
returns field_reporting.field_report_sessions language plpgsql security definer set search_path='pg_catalog' as $f$
declare s field_reporting.field_report_sessions;
begin
 if not exists(select from field_reporting.eligible_accounts where user_id=auth.uid()) then
   raise exception using errcode='42501',message='Compte actif et confirmé requis.';
 end if;
 select x.* into s from field_reporting.field_report_sessions x
 where x.id=sid and x.user_id=auth.uid()
 and exists(select from field_reporting.field_report_account_access a where a.report_id=x.report_id and a.user_id=auth.uid()
   union all select from field_reporting.field_admins a where a.user_id=auth.uid()) for update;
 if not found then raise exception using errcode='42501',message='Rapport inaccessible pour ce compte.';end if;
 if s.promoter_id is null then raise exception 'Le rapport doit être associé à un ambassadeur GI.';end if;
 return s;
end $f$;
revoke all on function field_reporting.photo_session(uuid) from public,anon,authenticated;

create function field_reporting.photo_context()
returns jsonb language sql security definer set search_path='pg_catalog' as $f$
 select coalesce(jsonb_agg(j order by worked_day desc,id),'[]') from (
 select s.id,coalesce(s.assignment_day,g.day,(s.started_at at time zone 'Europe/Paris')::date) as worked_day,
 jsonb_build_object('id',s.id,'title',v.title,'terminal_label',s.terminal_label,
  'date',coalesce(s.assignment_day,g.day,(s.started_at at time zone 'Europe/Paris')::date),
  'promoter_name',coalesce(p.full_name,s.promoter_id::text),'stores',stores.value) j
 from field_reporting.field_report_sessions s
 join field_reporting.field_report_versions v on (v.report_id,v.version)=(s.report_id,s.version)
 left join public."GI_ScheduleV2" g on g.id=s.shift_id
 left join public."GI_promoters" p on p.id=s.promoter_id
 cross join lateral (
  select jsonb_agg(jsonb_build_object('id',x.store_id,'label',x.store_label,'brands',x.brands) order by x.store_label) value
  from (select c.store_id,c.store_label,jsonb_agg(jsonb_build_object('id',c.brand_id,'label',c.brand_label) order by c.brand_label) brands
   from field_reporting.photo_choices(s) c group by c.store_id,c.store_label) x
 ) stores
 where s.user_id=auth.uid() and s.promoter_id is not null and stores.value is not null
 and exists(select from field_reporting.eligible_accounts where user_id=auth.uid())
 and (exists(select from field_reporting.field_report_account_access a where a.report_id=s.report_id and a.user_id=auth.uid())
   or exists(select from field_reporting.field_admins a where a.user_id=auth.uid()))
 order by worked_day desc,s.id limit 100
 ) q
$f$;
revoke all on function field_reporting.photo_context() from public,anon,authenticated;

create function public.field_photo_context()
returns jsonb language sql security invoker set search_path='' as $f$
 select field_reporting.photo_context();
$f$;
revoke all on function public.field_photo_context() from public,anon,authenticated;
grant execute on function public.field_photo_context(),field_reporting.photo_context() to authenticated;

create function field_reporting.prepare_photos(p_request_id uuid,p_visit jsonb,p_photos jsonb)
returns jsonb language plpgsql security definer set search_path='pg_catalog' as $f$
declare s field_reporting.field_report_sessions; previous field_reporting.photo_submissions; p record;
begin
 if p_request_id is null or jsonb_typeof(p_visit) is distinct from 'object'
   or jsonb_typeof(p_photos) is distinct from 'array' or octet_length(p_photos::text)>12000 then raise exception 'Envoi invalide.';end if;
 s:=field_reporting.photo_session((p_visit->>'session_id')::uuid);
 if jsonb_array_length(p_photos) not between 1 and 5 then raise exception 'Choisis entre une et cinq photos.';end if;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(p_photos) x)<>jsonb_array_length(p_photos) then raise exception 'Références photo invalides.';end if;
 for p in select * from jsonb_to_recordset(p_photos) as x(id uuid,brand_id bigint,name text,mime text,size integer,sha256 text,label text) loop
   if p.id is null or coalesce(length(p.name),0) not between 1 and 200
    or p.mime is null or p.mime not in ('image/jpeg','image/png','image/webp')
    or p.size is null or p.size not between 1 and 5242880
    or p.sha256 is null or p.sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(length(btrim(p.label)),0) not between 1 and 200 then raise exception 'Vérifie les photos et les légendes.';end if;
   if not exists(select from field_reporting.photo_choices(s) c where c.store_id=(p_visit->>'store_id')::bigint and c.brand_id=p.brand_id) then
     raise exception using errcode='42501',message='Boutique ou marque inaccessible pour ce rapport.';
   end if;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended('field-photo:'||p_request_id::text,0));
 select * into previous from field_reporting.photo_submissions where request_id=p_request_id;
 if found then
   if previous.user_id<>auth.uid() or previous.visit<>p_visit or previous.photos<>p_photos then raise exception 'Référence déjà utilisée avec un autre envoi.';end if;
 else
   insert into field_reporting.photo_submissions(request_id,user_id,session_id,visit,photos) values(p_request_id,auth.uid(),s.id,p_visit,p_photos);
 end if;
 return jsonb_build_object('result',previous.result,'photos',(
  select jsonb_agg(x||jsonb_build_object('url','https://stpublicclient.blob.core.windows.net/photo/Globe%20TR/Gallerypictures/FieldReport/'||
    (x->>'brand_id')||'/'||(p_visit->>'store_id')::bigint||'/'||p_request_id::text||'/'||(x->>'id')::uuid||'.'||
    case x->>'mime' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' else 'webp' end))
  from jsonb_array_elements(p_photos) x));
end $f$;
revoke all on function field_reporting.prepare_photos(uuid,jsonb,jsonb) from public,anon,authenticated;
create function public.prepare_field_report_photos(p_request_id uuid,p_visit jsonb,p_photos jsonb)
returns jsonb language sql security invoker set search_path='' as $f$
 select field_reporting.prepare_photos(p_request_id,p_visit,p_photos);
$f$;
revoke all on function public.prepare_field_report_photos(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.prepare_field_report_photos(uuid,jsonb,jsonb),field_reporting.prepare_photos(uuid,jsonb,jsonb) to authenticated;

create function field_reporting.finish_photos(p_request_id uuid,p_user_id uuid)
returns jsonb language plpgsql security definer set search_path='pg_catalog' as $f$
declare pending field_reporting.photo_submissions; s field_reporting.field_report_sessions; prepared jsonb;
 p record; picture_id bigint; pictures jsonb:='[]'; worked_day date; sequence_name regclass;
begin
 -- Lock session first, matching prepare and avoiding reversed lock order on retries.
 select * into pending from field_reporting.photo_submissions where request_id=p_request_id and user_id=p_user_id;
 if not found then raise exception 'Envoi non préparé.';end if;
 perform set_config('request.jwt.claim.sub',p_user_id::text,true);
 s:=field_reporting.photo_session(pending.session_id);
 prepared:=field_reporting.prepare_photos(p_request_id,pending.visit,pending.photos);
 select * into pending from field_reporting.photo_submissions where request_id=p_request_id for update;
 if pending.result is not null then return pending.result;end if;
 select coalesce(s.assignment_day,g.day,(s.started_at at time zone 'Europe/Paris')::date) into worked_day
 from (select 1) q left join public."GI_ScheduleV2" g on g.id=s.shift_id;
 -- Legacy picture imports can leave the identity behind max(id). Serialize with
 -- other picture writers, as in Bollinger, before allocating the new picture IDs.
 lock table public.pictures in share row exclusive mode;
 sequence_name:=pg_get_serial_sequence('public.pictures','id')::regclass;
 perform setval(sequence_name,greatest(coalesce((select max(id) from public.pictures),1),coalesce(pg_sequence_last_value(sequence_name),1)));
 for p in select * from jsonb_to_recordset(prepared->'photos') as x(id uuid,brand_id bigint,name text,mime text,size integer,sha256 text,label text,url text) loop
   insert into public.pictures(guid,brand_id,brand_guid,store_id,promoter_id,shift_id,date,label,url,ext,labeljson)
   select p.id::text,p.brand_id,c.brand_guid,c.store_id,s.promoter_id,s.shift_id,worked_day,p.label,p.url,
    case p.mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' else 'webp' end,
    jsonb_build_object('source','field-report','report_id',s.report_id,'session_id',s.id,'request_id',p_request_id,
      'original_name',p.name,'content_type',p.mime,'size_bytes',p.size,'sha256',p.sha256)
   from field_reporting.photo_choices(s) c where c.store_id=(pending.visit->>'store_id')::bigint and c.brand_id=p.brand_id
   returning id into strict picture_id;
   pictures:=pictures||jsonb_build_array(jsonb_build_object('id',picture_id,'url',p.url,'label',p.label,'brand_id',p.brand_id));
 end loop;
 update field_reporting.photo_submissions set result=jsonb_build_object('pictures',pictures) where request_id=p_request_id returning result into prepared;
 return prepared;
end $f$;
revoke all on function field_reporting.finish_photos(uuid,uuid) from public,anon,authenticated;
create function public.finish_field_report_photos(p_request_id uuid,p_user_id uuid)
returns jsonb language sql security invoker set search_path='' as $f$
 select field_reporting.finish_photos(p_request_id,p_user_id);
$f$;
revoke all on function public.finish_field_report_photos(uuid,uuid) from public,anon,authenticated;
grant usage on schema field_reporting to service_role;
grant execute on function public.finish_field_report_photos(uuid,uuid),field_reporting.finish_photos(uuid,uuid) to service_role;
commit;
