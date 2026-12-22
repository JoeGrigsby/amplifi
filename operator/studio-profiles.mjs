const uid = () => crypto.randomUUID();

export function emptyStudioWorkspace() {
  return { operators: [], assets: [], mechs: [], licenses: [], workspaces: ['Pilot Enterprise'], active: null };
}

export function loadTestProfiles(db) {
  const samples = [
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

