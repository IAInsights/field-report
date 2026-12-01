import {el,button,actions} from './field-controls.js?v=20261130-report1';

const numbers=new Intl.NumberFormat('fr-FR');
const percents=new Intl.NumberFormat('fr-FR',{style:'percent',maximumFractionDigits:1});
const dates=new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeZone:'Europe/Paris'});
const moments=new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Paris'});
const integer=n=>numbers.format(Number(n) || 0);
function dateText(value,withTime=false) {
  if (!value) return '';
  const d=new Date(value);
  return Number.isNaN(d.getTime()) ? '' : (withTime?moments:dates).format(d);
}
function status(text,cls='') {
  const p=el('p',cls,text);
  p.setAttribute('role','status');
  return p;
}
function problem(root,title,detail,retry,onBack) {
  const panel=el('section','result-message');
  panel.append(el('h1','',title),el('p','muted',detail));
  const controls=actions();
  if (retry) controls.append(button('Réessayer',retry));
  if (onBack) controls.append(button('Retour aux rapports',onBack,'ghost'));
  panel.append(controls);
  root.replaceChildren(panel);
}

export async function renderReports(root,{manage,openResult,clientUrl,isCurrent=()=>true}) {
  const options={manage,openResult,clientUrl,isCurrent};
  root.replaceChildren(status('Chargement des rapports…','waiting'));
  let reports;
  try {
    reports=await manage('list');
    if (!Array.isArray(reports)) throw Error('Missing report list');
  } catch {
    if (isCurrent()) problem(root,'Rapports indisponibles','La liste des rapports n’a pas pu être chargée.',()=>renderReports(root,options));
    return;
  }
  if (!isCurrent()) return;
  const heading=el('header','result-heading');
  heading.append(el('h1','','Rapports'),el('p','muted','Toute personne qui reçoit le lien client peut consulter, sans connexion, les KPI agrégés du rapport concerné.'));
  root.replaceChildren(heading);
  if (!reports.length) {
    root.append(el('p','result-message','Les rapports créés dans l’espace manager apparaîtront ici.'));
    return;
  }
  const list=el('div','results-list');
  root.append(list);
  for (const report of reports) {
    const card=el('article','result-report-card');
    const title=el('h2','',report.title);
    const total=Number(report.submissions) || 0;
    const info=el('div','result-report-info');
    const sent=total ? integer(total)+' rapport'+(total>1?'s':'')+' terrain reçu'+(total>1?'s':'') : 'Aucun rapport terrain reçu';
    info.append(title,el('p','result-list-meta',sent+(report.last_submission?' · Dernier envoi le '+dateText(report.last_submission,true):'')));
    const controls=el('div','result-report-controls');
    const feedback=status('','result-action-feedback');
    const manualCopy=el('div','result-manual-link');
    card.append(info,controls,feedback,manualCopy);
    list.append(card);
    let token=report.token, busy=false;
    function showLinkField(url) {
      const field=el('label','field','Lien client à copier');
      const input=el('input');
      input.type='url';input.readOnly=true;input.value=url;
      field.append(input);manualCopy.replaceChildren(field);
      input.focus();input.select();
      feedback.textContent='Le lien est sélectionné. Copie-le pour le partager.';
    }
    async function copy() {
      const url=String(clientUrl(token));
      try {
        await navigator.clipboard.writeText(url);
        if (isCurrent() && token) feedback.textContent='Lien client copié.';
      } catch {
        if (isCurrent() && token) showLinkField(url);
      }
    }
    async function setShare(create) {
      if (busy) return;
      if (!create && !window.confirm('Désactiver le lien client de « '+report.title+' » ? Toute personne qui l’utilise perdra l’accès à ces résultats.')) return;
      busy=true;feedback.textContent=create?'Création du lien…':'Désactivation du lien…';
      controls.querySelectorAll('button').forEach(b=>{b.disabled=true;});
      try {
        const res=await manage(create?'create':'revoke',report.id);
        if (create && !res?.token) throw Error('Missing share token');
        if (!isCurrent()) return;
        token=create?res.token:null;
        manualCopy.replaceChildren();
        draw();
        controls.querySelector('[data-share-action]')?.focus();
        feedback.textContent=create?'Le lien client est prêt à copier.':'Lien client désactivé.';
      } catch {
        if (isCurrent()) {
          feedback.textContent='La modification n’a pas pu être confirmée.';
          manualCopy.replaceChildren(button('Actualiser la liste',()=>renderReports(root,options),'secondary'));
        }
      } finally {
        busy=false;
        controls.querySelectorAll('button').forEach(b=>{b.disabled=false;});
      }
    }
    function draw() {
      controls.replaceChildren();
      controls.append(button('Voir les résultats',()=>openResult(report.id),'secondary'));
      if (token) {
        const copyButton=button('Copier le lien client',copy,'primary');
        copyButton.setAttribute('data-share-action','copy');
        const open=el('a','result-text-action','Ouvrir le lien client');
        open.href=String(clientUrl(token));open.target='_blank';open.rel='noopener noreferrer';
        const revoke=button('Désactiver le lien',()=>setShare(false),'ghost');
        revoke.classList.add('result-text-action');
        controls.append(copyButton,open,revoke);
      } else if (Number(report.published_version)>0) {
        const create=button('Créer le lien client',()=>setShare(true),'primary');
        create.setAttribute('data-share-action','create');controls.append(create);
      } else {
        controls.append(el('small','muted','En brouillon · Publie le formulaire pour activer le partage.'));
      }
    }
    draw();
  }
}

function panel(title) {
  const section=el('section','results-panel');
  section.append(el('h2','',title));
  return section;
}
function metrics(items) {
  const list=el('dl','result-kpis');
  for (const [label,n] of items) {
    const group=el('div');
    const value=el('dd',n==null?'result-kpi-missing':'',n==null?'Non disponible':integer(n));
    group.append(el('dt','',label),value);
    list.append(group);
  }
  return list;
}
function ratios(rows,denominator) {
  const list=el('dl','result-ratios');
  for (const [label,value] of rows) {
    const group=el('div','result-ratio');
    const amount=el('dd','',integer(value)+(denominator?' · '+percents.format(value/denominator):''));
    group.append(el('dt','',label),amount);
    const meter=el('meter');
    meter.min=0;meter.max=Math.max(1,denominator,value);meter.value=value;
    meter.setAttribute('aria-hidden','true');
    const bar=el('dd','result-ratio-bar');bar.append(meter);
    group.append(bar);list.append(group);
  }
  return list;
}
function table(caption,headers,rows) {
  const wrap=el('div','result-table-wrap');
  wrap.tabIndex=0;
  wrap.setAttribute('role','region');wrap.setAttribute('aria-label',caption);
  const tbl=el('table','result-table');
  const head=el('thead'),headRow=el('tr');
  for (const title of headers) {
    const th=el('th','',title);th.scope='col';headRow.append(th);
  }
  head.append(headRow);
  const body=el('tbody');
  for (const values of rows) {
    const row=el('tr');
    values.forEach((v,i)=>{
      const cell=el(i?'td':'th','',v);
      if (i===0) cell.scope='row';
      row.append(cell);
    });
    body.append(row);
  }
  tbl.append(head,body);wrap.append(tbl);return wrap;
}
function dayAndPlace(report,isExtime) {
  const section=panel('Détail des résultats');
  for (const [title,prefix,key,rows] of [
    ['Par terminal ou lieu','Lieu','label',report.terminals],
    ['Par jour','Date','day',report.daily]
  ]) {
    if (!rows?.length) continue;
    const details=el('details','result-detail-table');
    const sorted=key==='day'?[...rows].sort((a,b)=>b.day.localeCompare(a.day)):rows;
    const headers=[prefix,'Rapports reçus'];
    if (isExtime) headers.push('Approchés','Qualifiés','Accompagnés','Leaflets');
    const data=sorted.map(row=>[
      key==='day'?dateText(row.day):row.label,integer(row.submitted),
      ...(isExtime?[row.approached,row.qualified,row.accompanied,row.leaflets].map(integer):[])
    ]);
    details.append(el('summary','',title),table(title,headers,data));
    section.append(details);
  }
  return section;
}

export async function renderResults(root,{load,onBack,isCurrent=()=>true,onLoaded}) {
  const options={load,onBack,isCurrent,onLoaded};
  root.replaceChildren(status('Chargement des résultats…','waiting'));
  let report;
  try {
    report=await load();
    if (report!=null && !report.totals) throw Error('Missing results');
  } catch {
    if (isCurrent()) problem(root,'Résultats indisponibles','Le chargement a échoué. Vérifiez votre connexion et réessayez.',()=>renderResults(root,options),onBack);
    return false;
  }
  if (!isCurrent()) return false;
  if (report==null) {
    problem(root,onBack?'Rapport introuvable':'Lien client indisponible',onBack?'Ce rapport n’est plus disponible.':'Ce lien est incomplet ou a été désactivé. Demandez un nouveau lien à votre contact GLOBE.',null,onBack);
    return false;
  }
  const page=el('div','results-sheet');
  root.replaceChildren(page);
  if (onBack) page.append(button('Retour aux rapports',onBack,'ghost'));
  const header=el('header','result-heading result-sheet-heading');
  header.append(el('p','eyebrow','Résultats terrain'),el('h1','',report.title));
  const totals=report.totals, submitted=Number(totals.submitted)||0;
  const first=report.period?.first,last=report.period?.last;
  const period=first===last?dateText(first):first&&last?'Du '+dateText(first)+' au '+dateText(last):'';
  if (submitted) header.append(el('p','muted',[period,integer(submitted)+' rapport'+(submitted>1?'s':'')+(report.kind==='extime'?' journalier'+(submitted>1?'s':''):' terrain')+' reçu'+(submitted>1?'s':'')].filter(Boolean).join(' · ')));
  page.append(header);
  if (report.kind==='extime' && report.coverage) {
    const c=report.coverage,coverage=panel('Couverture des créneaux GI');
    coverage.append(metrics([
      ['Créneaux GI planifiés',c.planned],['Créneaux GI réalisés',c.covered],
      ['Absences (GI)',c.absent],['Retards constatés',c.late]
    ]));
    const publication=dateText(c.as_of);
    const context=['Un rapport journalier regroupe les créneaux d’un même ambassadeur sur une journée.'];
    if (publication) context.push('Planning arrêté au '+publication+'.');
    context.push('Statut GI renseigné pour '+integer(c.with_status)+' créneau'+(Number(c.with_status)===1?'':'x')+'.');
    context.push('Ponctualité mesurable pour '+integer(c.timed)+' prise'+(Number(c.timed)===1?'':'s')+' de poste.');
    coverage.append(el('p','result-coverage-note',context.join(' ')));
    page.append(coverage);
  }
  if (!submitted) {
    const empty=el('section','result-message');
    empty.append(el('h2','','Aucun rapport terrain reçu'),el('p','muted','Les résultats apparaîtront ici dès le premier envoi.'));
    page.append(empty);
  } else {
    const extime=report.kind==='extime';
    if (extime) {
      const activity=panel('Activité des ambassadeurs');
      activity.append(metrics([
        ['Passagers approchés',totals.approached],['Échanges qualifiés',totals.qualified],
        ['Accompagnés en boutique',totals.accompanied],['Leaflets distribués',totals.leaflets]
      ]));
      page.append(activity);
      const split=el('div','result-panel-grid');
      if (totals.approached>=totals.qualified && totals.qualified>=totals.accompanied) {
        const groups=panel('Répartition des passagers');
        groups.append(ratios([['Approches seules',totals.approached-totals.qualified],['Échanges qualifiés sans accompagnement',totals.qualified-totals.accompanied],['Accompagnés en boutique',totals.accompanied]],Number(totals.approached)));
        split.append(groups);
      }
      const needs=panel('Demandes des passagers');
      if (report.needs?.length) {
        needs.append(ratios(report.needs.map(row=>[row.label,row.count]),Number(totals.qualified)));
      } else needs.append(el('p','muted','Aucune demande renseignée.'));
      split.append(needs);page.append(split);
      const locations=panel('Destinations et boutiques');
      if (report.destinations?.length) {
        locations.append(el('p','muted','Les destinations saisies librement sont regroupées par catégorie.'),table('Destinations et boutiques',['Destination','Recommandations','Accompagnements'],report.destinations.map(row=>[row.label,integer(row.recommended),integer(row.accompanied)])));
      } else locations.append(el('p','muted','Aucune destination renseignée.'));
      page.append(locations);
    }
    if (report.questions?.length) {
      const questions=panel(extime?'Observations de fin de journée':'Réponses au questionnaire');
      const grid=el('div','result-questions');
      for (const question of report.questions) {
        const group=el('div','result-question');group.append(el('h3','',question.label));
        const options=el('dl','result-answers');
        for (const answer of question.answers||[]) {
          const item=el('div');
          item.append(el('dt','',answer.label),el('dd','',integer(answer.count)));
          options.append(item);
        }
        group.append(options);grid.append(group);
      }
      questions.append(grid);page.append(questions);
    }
    if (report.daily?.length || report.terminals?.length) page.append(dayAndPlace(report,extime));
  }
  onLoaded?.(report);
  return true;
}
