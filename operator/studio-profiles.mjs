const uid = () => crypto.randomUUID();

export function emptyStudioWorkspace() {
  return { operators: [], assets: [], mechs: [], licenses: [], workspaces: ['Pilot Enterprise'], active: null };
}

export function loadTestProfiles(db) {
  const samples = db.demoRosterImported ? [] : [
    {
      key: 'sample-child-development',
      name: 'Alex Morgan',
      type: 'Independent',
      domain: 'Early childhood education',
      credentials: 'Fictional early childhood educator',
      mech: 'Classroom Routines Planner',
      purpose: 'Help educators plan predictable transitions and classroom routines.',
    },
    {
      key: 'sample-organizational-change',
      name: 'Jordan Reyes',
      type: 'Enterprise',
      workspace: 'Pilot Enterprise',
      domain: 'Organizational change',
      credentials: 'Fictional organizational development lead',
      mech: 'Change Readiness Advisor',
      purpose: 'Help team leads assess readiness and plan a phased rollout.',
    },
  ];
  for (const sample of samples) {
    if (db.operators.some(operator => operator.demoKey === sample.key)) continue;
    const id = uid();
    db.operators.push({
      id, demoKey: sample.key, name: sample.name, type: sample.type,
      workspace: sample.workspace, domain: sample.domain,
      credentials: sample.credentials, rights: 'Fictional test profile',
    });
    db.mechs.push({
      id: uid(), operatorId: id, name: sample.mech, purpose: sample.purpose,
      visibility: 'Private', commercialModel: 'One-time', licenseTerms: 'Evaluation only',
      links: [],
    });
  }
  const joe = ensureJoePilot(db);
  if (!db.operators.some(operator => operator.id === db.active)) db.active = joe.id;
}

export function isJoeProfile(operator) {
  return operator?.demoKey === 'joe-pilot' ||
    (!operator?.demoKey && operator?.name?.trim().toLowerCase() === 'joe grigsby');
}

export function ensureJoePilot(db) {
  const active = db.operators.find(operator => operator.id === db.active);
  let o = db.operators.find(operator => operator.demoKey === 'joe-pilot') ??
    (isJoeProfile(active) ? active : db.operators.find(isJoeProfile));
  if (o) {
    o.demoKey = 'joe-pilot';
  } else {
    o = {id:uid(),demoKey:'joe-pilot',name:'Joe Grigsby',type:'Independent',domain:'Marketing integration, agentic solution development, AI operating models',credentials:'Marketing and AI leadership — draft profile for review',rights:'Draft; no proprietary client material included'};db.operators.push(o);
  }
  const specs=[['Marketing Integration Advisor','Align marketing disciplines, partners and workflows around shared outcomes.','Map dependencies, identify integration opportunities, clarify decision rights.','Assess shared outcomes, duplication, specialist needs and measurable value.','Escalate unresolved ownership and missing evidence.','Given overlapping agency scopes, propose a shared brief and distinct decision owners.'],['Agentic Solution Development Advisor','Translate business problems into practical agentic solutions.','Define tasks, tools, orchestration, evaluation and human oversight.','Start with the problem, assess feasibility, prototype and evaluate against baseline.','Require authorization for consequential actions and protect sensitive inputs.','Given a manual workflow, propose an agent design and measurable acceptance criteria.'],['AI Operating Model and Adoption Advisor','Help organizations embed AI into everyday operations.','Design intake, governance, roles, training, rollout and measurement.','Assess readiness, prioritize pilots, establish ownership and measure adoption and outcomes.','Escalate compliance risks and avoid unsupported productivity claims.','Given a fragmented AI rollout, propose governance, pilot sequencing and adoption measures.']];for(const [name,purpose,capabilities,criteria,boundaries,tests] of specs){if(db.mechs.some(m=>m.operatorId===o.id&&m.name===name))continue;db.mechs.push({id:uid(),operatorId:o.id,name,purpose,capabilities,criteria,boundaries,tests,data:'Illustrative draft; operator validation required.',visibility:'Private',licenseTerms:'Free development evaluation only',price:'0',commercialModel:'One-time',billingTerms:'Not active',links:[]})}
  return o;
}


export function studioPhotoUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function studioPhotoData(value) {
  const prefix = 'data:image/webp;base64,';
  if (typeof value !== 'string' || !value.startsWith(prefix) || value.length > 200_023) return '';
  try {
    const bytes = atob(value.slice(prefix.length));
    return bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP' ? value : '';
  } catch {
    return '';
  }
}

export function importDemoRoster(db, roster) {
  const valid = (value, max) => typeof value === 'string' && value.trim() && value.length <= max;
  const mechFields = ['name', 'purpose', 'capabilities', 'criteria', 'boundaries', 'tests'];
  if (!Array.isArray(roster) || !roster.length || roster.length > 50) {
    throw Error('Choose a demo roster with 1 to 50 operators.');
  }
  const keys = new Set();
  for (const entry of roster) {
    if (!entry || !/^shortlist-[a-z0-9-]{1,90}$/.test(entry.key) || keys.has(entry.key) ||
        !valid(entry.name, 100) || isJoeProfile(entry) || !valid(entry.domain, 120) ||
        !valid(entry.credentials, 1200) || !valid(entry.location, 120) ||
        !valid(entry.website, 400) || !studioPhotoUrl(entry.website) ||
        (entry.photoData !== undefined && !studioPhotoData(entry.photoData)) ||
        (entry.photo && (!valid(entry.photo, 2048) || !studioPhotoUrl(entry.photo))) ||
        !Array.isArray(entry.mechs) || entry.mechs.length < 1 || entry.mechs.length > 3 ||
        entry.mechs.some(mech => !mech || mechFields.some(field => !valid(mech[field], field === 'name' ? 120 : 2000))) ||
        new Set(entry.mechs.map(mech => mech.name)).size !== entry.mechs.length) {
      throw Error('The roster has an invalid operator or Mech.');
    }
    keys.add(entry.key);
  }

  const retired = new Set(db.operators.filter(operator =>
    ['sample-child-development', 'sample-organizational-change'].includes(operator.demoKey)
  ).map(operator => operator.id));
  if (retired.size) {
    const retiredMechs = new Set(db.mechs.filter(mech => retired.has(mech.operatorId)).map(mech => mech.id));
    const archive = db.archivedTestProfiles ??= {};
    for (const [collection, shouldArchive] of [
      ['operators', item => retired.has(item.id)],
      ['assets', item => retired.has(item.operatorId)],
      ['mechs', item => retiredMechs.has(item.id)],
      ['licenses', item => retiredMechs.has(item.mechId)],
      ['deployments', item => retiredMechs.has(item.mechId)],
    ]) {
      const items = db[collection] ?? [];
      archive[collection] = [...(archive[collection] ?? []), ...items.filter(shouldArchive)];
      db[collection] = items.filter(item => !shouldArchive(item));
    }
  }
  const joe = db.operators.find(isJoeProfile) ?? ensureJoePilot(db);
  if (!db.operators.some(operator => operator.id === db.active)) db.active = joe.id;

  for (const entry of roster) {
    let operator = db.operators.find(item => item.demoKey === entry.key);
    if (!operator) {
      operator = {
        id: uid(), demoKey: entry.key, synthetic: true, name: entry.name, type: 'Independent',
        domain: entry.domain, credentials: entry.credentials, location: entry.location,
        profileHeadline: entry.domain, profileWebsite: entry.website, profilePhoto: studioPhotoUrl(entry.photo),
        rights: 'Synthetic demo profile for private evaluation.',
      };
      db.operators.push(operator);
    }
    if (entry.photoData && !operator.profilePhoto && operator.profilePhotoData === undefined) {
      operator.profilePhotoData = entry.photoData;
    }
    for (const mech of entry.mechs) {
      if (db.mechs.some(item => item.operatorId === operator.id && item.name === mech.name)) continue;
      db.mechs.push({
        ...Object.fromEntries(mechFields.map(field => [field, mech[field]])),
        id: uid(), operatorId: operator.id, visibility: 'Private', links: [],
        data: 'Synthetic Mech for private evaluation. Use supplied or anonymized examples.',
        licenseTerms: 'Private evaluation only', price: '0', commercialModel: 'One-time', billingTerms: 'Not active',
      });
    }
  }
  db.demoRosterImported = true;
}
