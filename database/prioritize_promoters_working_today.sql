CREATE OR REPLACE FUNCTION field_reporting.promoter_works_today(ids bigint[], person bigint)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'pg_catalog'
AS $function$
 select exists (
   select from field_reporting.source_schedule_v2 g
   where g.campaign_id=any(ids) and g.promoter_id=person
     and g.day=(now() at time zone 'Europe/Paris')::date
     and coalesce(g.timeslot_status,'') not in ('Annulé','Absent')
   union all
   select from field_reporting.source_schedule s
   where s.campaign_id=any(ids) and s.promoter_id=person
     and s.date=(now() at time zone 'Europe/Paris')::date
     and not exists (
       select from field_reporting.source_schedule_v2 g
       where g.campaign_id=s.campaign_id and g.promoter_id=s.promoter_id
         and g.day=s.date and g.pos_id is not distinct from s.store_id
     )
 )
$function$;
REVOKE ALL ON FUNCTION field_reporting.promoter_works_today(bigint[],bigint) FROM PUBLIC, anon, authenticated;

DO $patch$
DECLARE original text; revised text;
BEGIN
 select pg_get_functiondef('field_reporting.dispatch(text,jsonb)'::regprocedure) into original;
 revised:=replace(original,
 $old$select coalesce(jsonb_agg(to_jsonb(p) order by lower(p.name),p.id),'[]') into result
       from field_reporting.campaign_roster(field_reporting.campaign_ids(p_input)) p;$old$,
 $new$select coalesce(jsonb_agg(to_jsonb(p) order by p.working_today desc,lower(p.name),p.id),'[]') into result
       from (select roster.*,field_reporting.promoter_works_today(field_reporting.campaign_ids(p_input),roster.id) as working_today
         from field_reporting.campaign_roster(field_reporting.campaign_ids(p_input)) roster) p;$new$);
 if revised=original then raise exception 'Manager roster patch target missing'; end if;
 original:=revised;
 revised:=replace(original,
 $old$select coalesce(jsonb_agg(to_jsonb(p) order by lower(p.name),p.id),'[]') into result
     from field_reporting.collection_promoters(r.id,v.config,uid,promoter,shared or admin_ok,shared) p;$old$,
 $new$select coalesce(jsonb_agg(to_jsonb(p) order by p.working_today desc,lower(p.name),p.id),'[]') into result
     from (select roster.*,field_reporting.promoter_works_today(field_reporting.campaign_ids(v.config),roster.id) as working_today
       from field_reporting.collection_promoters(r.id,v.config,uid,promoter,shared or admin_ok,shared) roster) p;$new$);
 if revised=original then raise exception 'Collection roster patch target missing'; end if;
 execute revised;
END $patch$;
