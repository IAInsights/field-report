create table zurich_visit_private.profile (singleton boolean primary key default true check(singleton), campaign_id bigint not null);
insert into zurich_visit_private.profile(campaign_id) values (5559);
alter table zurich_visit_private.profile enable row level security;
create view zurich_visit_private.shifts as
select distinct s.day::date visit_day,s.campaign_id,s.promoter_id,p.full_name,lower(trim(p.email)) email
from public."GI_ScheduleV2" s join zurich_visit_private.profile c on c.campaign_id=s.campaign_id
join public."GI_promoters" p on p.id=s.promoter_id and p."Active"
where s.pos_id=49 and s.campaign_active and (s.timeslot_status is null or s.timeslot_status='Animé')
and exists(select from public."GI_campaigns" g where g.id=s.campaign_id and s.day between g.start_date and g.end_date);
create view zurich_visit_private.visit_access as
select user_id,promoter_id from zurich_visit_private.staff
union all
select distinct e.user_id,s.promoter_id from field_reporting.eligible_accounts e
join zurich_visit_private.shifts s on s.email=e.email
where not exists(select 1 from zurich_visit_private.staff a where a.user_id=e.user_id)
and not exists(select 1 from public."GI_promoters" p where p."Active" and lower(trim(p.email))=e.email and p.id<>s.promoter_id);
revoke all on zurich_visit_private.profile,zurich_visit_private.shifts,zurich_visit_private.visit_access from public,anon,authenticated;
create function zurich_visit_private.check_shift(u uuid,v jsonb) returns bigint language plpgsql set search_path='' as $$
declare c bigint; begin
if not (v ? 'campaign_id') and exists(select from zurich_visit_private.staff where user_id=u) then return null; end if;
select s.campaign_id into c from zurich_visit_private.shifts s join zurich_visit_private.visit_access a using(promoter_id)
where a.user_id=u and s.visit_day=(v->>'date')::date and s.campaign_id=(v->>'campaign_id')::bigint and s.visit_day<=(now() at time zone 'Europe/Zurich')::date;
if c is null then raise exception 'No assigned Zurich shift for this visit.' using errcode='42501'; end if;
return c; end $$;
revoke all on function zurich_visit_private.check_shift(uuid,jsonb) from public,anon,authenticated;
create function public.zurich_field_profile(p_campaign bigint default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); manager boolean:=exists(select from field_reporting.field_admins where user_id=u); slots jsonb;
begin
if p_campaign is not null then
 if not manager then raise exception 'Admin only' using errcode='42501'; end if;
 if not exists(select from public."GI_ScheduleV2" where campaign_id=p_campaign and pos_id=49 and campaign_name ilike '%bolling%' and campaign_name ilike '%store%check%' and campaign_active) then raise exception 'Choose an active Bollinger Store Check campaign at ZRH.'; end if;
 update zurich_visit_private.profile set campaign_id=p_campaign;
end if;
select jsonb_agg(jsonb_build_object('day',s.visit_day,'name',s.full_name,'mine',exists(select from zurich_visit_private.visit_access a where a.user_id=u and a.promoter_id=s.promoter_id)) order by abs(s.visit_day-(now() at time zone 'Europe/Zurich')::date),s.visit_day desc)
into slots from zurich_visit_private.shifts s where manager or exists(select from zurich_visit_private.visit_access a where a.user_id=u and a.promoter_id=s.promoter_id);
if not manager and slots is null then return null; end if;
return jsonb_build_object('campaign',(select campaign_id from zurich_visit_private.profile),'admin',manager,'today',(now() at time zone 'Europe/Zurich')::date,'slots',coalesce(slots,'[]'::jsonb));
end $$;
revoke all on function public.zurich_field_profile(bigint) from public,anon;
grant execute on function public.zurich_field_profile(bigint) to authenticated;
do $m$
declare f record; d text;
begin
for f in select proname,pg_get_functiondef(oid) src from pg_proc where pronamespace='zurich_visit_private'::regnamespace and proname in ('submit','prepare_photos','finish_photos','latest_prices') loop
 d:=replace(f.src,'zurich_visit_private.staff','zurich_visit_private.visit_access');
 if d=f.src then raise exception 'Unexpected access definition'; end if;
 if f.proname='submit' then
 d:=replace(d,'v_items := p_visit','v_campaign := zurich_visit_private.check_shift(v_user,p_visit); v_items := p_visit');
 d:=replace(replace(d,'select case when count(distinct s.campaign_id)=1','if v_campaign is null then select case when count(distinct s.campaign_id)=1'),'s.campaign_id in (4505,5559);','s.campaign_id in (4505,5559); end if;');
 elsif f.proname='prepare_photos' then
 d:=replace(d,'if p_request_id is null','perform zurich_visit_private.check_shift(v_user,p_visit); if p_request_id is null');
 end if;
 if f.proname in ('submit','prepare_photos') and position('check_shift' in d)=0 then raise exception 'Missing guard'; end if;
 execute d;
end loop; end $m$;

do $test$ begin
if not exists(select from zurich_visit_private.shifts where visit_day='2026-12-16' and campaign_id=5559) then raise exception 'Shift missing'; end if;
if public.zurich_field_profile() is not null then raise exception 'Unexpected anonymous access'; end if;
begin perform zurich_visit_private.check_shift(null,'{"campaign_id":5559,"date":"2026-12-16"}'); raise exception 'Missing guard'; exception when insufficient_privilege then null; end;
end $test$;
