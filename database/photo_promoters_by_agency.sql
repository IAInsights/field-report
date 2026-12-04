-- Agency membership alone controls the promoter list, independently of locations.
begin;
create or replace function field_reporting.photo_promoter_options()
returns table(id bigint,label text,agency_id bigint,sector_id bigint,store_id bigint)
language sql stable set search_path='pg_catalog' as $f$
 with memberships as (
  select m.promoter_id,m.company_id from public.gi_promoter_company_map m where m.is_activ is true
  union
  select p.id,p.company_id from public."GI_promoters" p where p.company_id is not null
   and not exists(select from public.gi_promoter_company_map m where m.promoter_id=p.id)
 )
 select distinct p.id,coalesce(nullif(field_reporting.photo_clean_text(coalesce(nullif(btrim(p.full_name),''),concat_ws(' ',p."first name",p."last name"))),''),'Promoteur #'||p.id),
   c.id,null::bigint,null::bigint
 from memberships m join public."GI_promoters" p on p.id=m.promoter_id and p."Active" is true
 join public."GI_company" c on c.id=m.company_id and c.active is true;
$f$;

create or replace function field_reporting.check_photo_selection(details jsonb)
returns jsonb language plpgsql set search_path='pg_catalog' as $f$
declare selected jsonb;
begin
 if not(details ?& array['agency_id','sector_id','promoter_id','comments'])
   or jsonb_typeof(details->'agency_id') is distinct from 'number'
   or jsonb_typeof(details->'sector_id') is distinct from 'number'
   or jsonb_typeof(details->'promoter_id') is distinct from 'number'
   or jsonb_typeof(details->'comments') is distinct from 'string'
   or length(details->>'comments')>2000 then
   raise exception 'Actualise le formulaire et renseigne l’agence, le secteur et le promoteur. Les commentaires sont limités à 2 000 caractères.';
 end if;
 select jsonb_build_object('agency_id',c.id,'agency_name',field_reporting.photo_clean_text(c.name),
   'sector_id',sec.id,'sector_name',field_reporting.photo_clean_text(sec."Name"),
   'promoter_id',p.id,'promoter_name',initcap(p.label)) into selected
 from field_reporting.photo_promoter_options() p
 join public."GI_company" c on c.id=p.agency_id
 join public."Sector" sec on sec.id=(details->>'sector_id')::bigint and sec.companyid=c.id
 join public."GI_stores" s on s.id=(details->>'store_id')::bigint and s."Sector_id"=sec.id and s.visible is true
 where p.agency_id=(details->>'agency_id')::bigint and p.id=(details->>'promoter_id')::bigint;
 if selected is null then raise exception using errcode='42501',message='Agence, secteur, boutique ou promoteur indisponible. Actualise les listes.';end if;
 return selected;
end $f$;

commit;
