CREATE OR REPLACE FUNCTION field_reporting.promoter_submitted_today(ids bigint[], person bigint)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'pg_catalog'
AS $function$
 select exists(select from field_reporting.field_report_sessions s
 join field_reporting.field_report_versions v on (v.report_id,v.version)=(s.report_id,s.version)
 left join public."GI_ScheduleV2" g on g.id=s.shift_id
 where s.promoter_id=person and s.status='closed'
 and coalesce(s.assignment_day,g.day)=(now() at time zone 'Europe/Paris')::date
 and field_reporting.campaign_ids(v.config)&&ids)
$function$;
REVOKE ALL ON FUNCTION field_reporting.promoter_submitted_today(bigint[],bigint) FROM PUBLIC,anon,authenticated;
DO $patch$
declare original text; revised text;
begin
 select pg_get_functiondef('field_reporting.dispatch(text,jsonb)'::regprocedure) into original;
 revised:=replace(original,
 'field_reporting.promoter_works_today(field_reporting.campaign_ids(p_input),roster.id) as working_today',
 'field_reporting.promoter_works_today(field_reporting.campaign_ids(p_input),roster.id) as working_today,field_reporting.promoter_submitted_today(field_reporting.campaign_ids(p_input),roster.id) as submitted_today');
 revised:=replace(revised,
 'field_reporting.promoter_works_today(field_reporting.campaign_ids(v.config),roster.id) as working_today',
 'field_reporting.promoter_works_today(field_reporting.campaign_ids(v.config),roster.id) as working_today,field_reporting.promoter_submitted_today(field_reporting.campaign_ids(v.config),roster.id) as submitted_today');
 if revised=original then raise exception 'Roster patch missing'; end if;
 execute revised;
 select pg_get_functiondef('field_reporting.received_report(text,uuid,jsonb)'::regprocedure) into original;
 revised:=replace(original,'select s.id,s.ended_at,','select s.id,s.report_revision,s.ended_at,');
 if revised=original then raise exception 'Receipt patch missing'; end if;
 execute revised;
 select pg_get_functiondef('field_reporting.manage_client_reports(text,uuid,jsonb)'::regprocedure) into original;
 revised:=replace(original,'  if p_action=''list'' then',
 $new$  if p_action='delete_submission' then
    return field_reporting.delete_received_report(p_report_id,p_input);
  end if;
  if p_action='list' then$new$);
 if revised=original then raise exception 'Manager patch missing'; end if;
 execute revised;
end $patch$;

CREATE OR REPLACE FUNCTION field_reporting.delete_received_report(rid uuid, input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $function$
declare target field_reporting.field_report_sessions;
begin
 if not exists(select from field_reporting.field_admins a
 join field_reporting.eligible_accounts ea on ea.user_id=a.user_id
 where a.user_id=auth.uid() and ea.email='ialmeida@globe-groupe.com') then
   raise exception using errcode='42501',message='Suppression réservée au manager.';
 end if;
 if input->'confirm_delete' is distinct from 'true'::jsonb then raise exception 'Confirme la suppression.'; end if;
 select * into target from field_reporting.field_report_sessions s
 where s.id=(input->>'session_id')::uuid and s.report_id=rid for update;
 if not found then return jsonb_build_object('deleted',true,'already_deleted',true); end if;
 if target.status<>'closed' then raise exception 'Seuls les rapports envoyés peuvent être supprimés ici.'; end if;
 if input->'report_revision' is distinct from to_jsonb(target.report_revision) then
   raise exception using errcode='PT409',message='Le rapport a changé. Recharge la page avant de le supprimer.';
 end if;
 delete from field_reporting.field_report_correction_drafts where session_id=target.id;
 delete from field_reporting.field_report_correction_history where session_id=target.id;
 delete from field_reporting.field_report_entries where session_id=target.id;
 delete from field_reporting.field_report_sessions where id=target.id;
 return jsonb_build_object('deleted',true);
end $function$;
REVOKE ALL ON FUNCTION field_reporting.delete_received_report(uuid,jsonb) FROM PUBLIC,anon,authenticated;
