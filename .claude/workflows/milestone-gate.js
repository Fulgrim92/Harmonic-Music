export const meta = {
  name: 'milestone-gate',
  description: 'Check a QUALIA milestone against its exit criteria in the real repo and return an evidence table for the director',
  whenToUse: 'When a milestone (0, A, B, C, D or E) looks finished and the director needs a review packet. Pass the milestone as args.',
  phases: [
    { title: 'Criteria', detail: 'extract the exit criteria and acceptance tests that apply' },
    { title: 'Verify', detail: 'one agent per criterion, run what can be run' },
    { title: 'Packet', detail: 'assemble the review packet' },
  ],
}

const milestone = typeof args === 'string' ? args : args && args.milestone
if (!milestone) throw new Error('Pass the milestone as args: "0", "A", "B", "C", "D" or "E"')

const MAX_CHECKS = 8

const CRITERIA = {
  type: 'object',
  properties: {
    checks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          criterion: { type: 'string' },
          source: { type: 'string', description: 'Where it comes from, e.g. "design §13 Milestone A item 2" or "design §14 Score correctness"' },
          howToVerify: { type: 'string' },
          needsHumanSenses: { type: 'boolean', description: 'True if passing requires listening, looking or playing' },
        },
        required: ['id', 'criterion', 'source', 'howToVerify', 'needsHumanSenses'],
      },
    },
  },
  required: ['checks'],
}

const VERDICT = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['pass', 'fail', 'unverified', 'needs_human'] },
    evidence: { type: 'string', description: 'Commands run with their actual output, or file:line references. Empty evidence means unverified.' },
    measured: { type: 'string', description: 'Any numbers actually measured, with the environment they were measured in' },
    forDirector: { type: 'string', description: 'What the director should listen to, look at or play, and how to launch it' },
  },
  required: ['verdict', 'evidence'],
}

phase('Criteria')
const criteria = await agent(
  `Project: QUALIA. Read QUALIA_design.md sections 13 and 14 and WORKFLOW.md section 4 in the repository root. ` +
    `List every exit criterion and acceptance test that applies to milestone ${milestone}. Merge near-duplicates so ` +
    `there are at most ${MAX_CHECKS} checks, most important first, each independently verifiable. For each, say how ` +
    'to verify it in this repository (which command, test or file to inspect). Do not modify any files.',
  { label: `criteria:${milestone}`, phase: 'Criteria', schema: CRITERIA },
)
if (!criteria || !criteria.checks.length) throw new Error(`No exit criteria found for milestone ${milestone}`)

const checks = criteria.checks.slice(0, MAX_CHECKS)
if (criteria.checks.length > MAX_CHECKS) {
  log(`Checking the first ${MAX_CHECKS} of ${criteria.checks.length} criteria; not checked: ` +
    criteria.checks.slice(MAX_CHECKS).map(c => c.id).join(', '))
}

const results = await pipeline(checks, check =>
  agent(
    `Project: QUALIA, milestone ${milestone} gate. Verify this one exit criterion against the actual repository.\n\n` +
      `CRITERION (${check.source}): ${check.criterion}\nSUGGESTED METHOD: ${check.howToVerify}\n\n` +
      'Rules: Run the real tests, build or scripts where they exist and quote their output. Do not modify, create or ' +
      'delete any project files (other agents are checking the same checkout); put any temporary output outside the ' +
      'repository. You cannot hear audio or judge visual beauty or game feel: if passing depends on that, do every ' +
      'objective check you can, then return needs_human and say exactly what the director should listen to, look at ' +
      'or play and how to launch it. If something could not be run, return unverified, never pass. Return fail only ' +
      'with concrete evidence. Never report a number you did not measure, and label the environment of any ' +
      'measurement (desktop numbers are not phone numbers).',
    { label: `verify:${check.id}`, phase: 'Verify', schema: VERDICT },
  ).then(v => ({ ...check, ...v })),
)

const done = results.filter(Boolean)
if (done.length < checks.length) log(`${checks.length - done.length} verification agents did not finish; those criteria are reported as unverified`)
const missing = checks.filter(c => !done.some(d => d.id === c.id))
  .map(c => ({ ...c, verdict: 'unverified', evidence: 'Verification agent did not complete.' }))
const all = done.concat(missing)

phase('Packet')
const packet = await agent(
  `Write the review packet for QUALIA milestone ${milestone} in Markdown, for the director who signs the gate. Use only ` +
    'the verification results below; do not upgrade any verdict and do not add claims. Structure: (1) one-paragraph ' +
    'status with counts of pass / fail / unverified / needs_human; (2) a table with columns Criterion, Source, Verdict, ' +
    'Evidence; (3) "For the director": a numbered list of what to listen to, look at or play, with launch commands, ' +
    'referring to the matching rubric in WORKFLOW.md section 5; (4) "Blocking": the fails and what would fix them; ' +
    '(5) "Unverified": what could not be checked and why. Return only the Markdown.\n\n' +
    JSON.stringify(all, null, 2),
  { label: 'review packet', phase: 'Packet' },
)

return packet
