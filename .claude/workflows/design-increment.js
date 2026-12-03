export const meta = {
  name: 'design-increment',
  description: 'Design one QUALIA feature: three independent proposals, each attacked by a critic, merged into one design card',
  whenToUse: 'Before building a mechanic, realm, discovery recipe or patch family with a wide solution space. Pass the feature as args (a string, or {feature, milestone}).',
  phases: [
    { title: 'Propose', detail: 'composer, player and engine seats each propose independently' },
    { title: 'Critique', detail: 'one critic per proposal tries to break it against the design doc' },
    { title: 'Synthesize', detail: 'merge the survivors into one design card' },
  ],
}

const feature = typeof args === 'string' ? args : args && args.feature
const milestone = (args && typeof args === 'object' && args.milestone) || 'unspecified'
if (!feature) throw new Error('Pass the feature to design as args, e.g. "counter-melody discovery in the forest"')

const CONTEXT =
  'Project: QUALIA. Read QUALIA_design.md (the spec, especially sections 1, 3, 5, 8, 9 and the design pillars) ' +
  'and WORKFLOW.md section 3 (the design card template) in the repository root, and skim src/ if it exists so the ' +
  'proposal fits what is already built. Do not modify any files.'

const SEATS = [
  {
    key: 'composer',
    brief:
      'You are the composer and music theorist. Start from what the player HEARS. Specify the exact score-level change ' +
      '(roles, harmony, motif transformation, rhythm, form), the timescale at which it commits, and why it is worth ' +
      'listening to with the screen off. Then derive the world effect from the music.',
  },
  {
    key: 'player',
    brief:
      'You are the game designer sitting in the seat of a first-time player with no music theory. Start from what the ' +
      'player DOES and FEELS in the first seconds: how the option is telegraphed, what the touch gesture is, what the ' +
      'immediate acknowledgement is, why they would want to do it again. Then derive the musical and world effects.',
  },
  {
    key: 'engine',
    brief:
      'You are the WebGPU and audio DSP engineer on a mid-range phone budget. Start from the CHEAPEST implementation ' +
      'that still delivers a striking result: draw calls, shader cost, voices, bundle bytes, what can be reused. ' +
      'Then state the musical and world effect that this cheap implementation can honestly deliver.',
  },
]

const PROPOSAL = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    playerExperience: { type: 'string' },
    musicalEffect: { type: 'string' },
    worldEffect: { type: 'string' },
    budget: { type: 'string' },
    cheapestProof: { type: 'string' },
    risks: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'playerExperience', 'musicalEffect', 'worldEffect', 'budget', 'cheapestProof', 'risks'],
}

const CRITIQUE = {
  type: 'object',
  properties: {
    violations: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concrete conflicts with a constraint, pillar or anti-pillar in QUALIA_design.md, citing the section',
    },
    weaknesses: { type: 'array', items: { type: 'string' } },
    worthKeeping: { type: 'array', items: { type: 'string' } },
    verdict: { type: 'string', enum: ['keep', 'salvage', 'reject'] },
  },
  required: ['violations', 'weaknesses', 'worthKeeping', 'verdict'],
}

const reviewed = await pipeline(
  SEATS,
  seat =>
    agent(
      `${CONTEXT}\n\n${seat.brief}\n\nPropose a design for this feature (milestone ${milestone}): ${feature}\n\n` +
        'Work alone; two other designers are proposing from different seats and you will not see their work. ' +
        'Be concrete enough that someone could build the cheapest proof tomorrow.',
      { label: `propose:${seat.key}`, phase: 'Propose', schema: PROPOSAL },
    ),
  (proposal, seat) =>
    agent(
      `${CONTEXT}\n\nA designer proposed the following for the feature "${feature}". Try to break it. Check it against ` +
        'the section 1 constraints, the design pillars and anti-pillars, the music theory requirements and the mobile ' +
        'budget. Ask: is the musical change real or cosmetic? Would a player with no theory understand it? Does it ' +
        'survive the player doing nothing? Is the cost estimate believable? Also list what is genuinely good in it.\n\n' +
        `PROPOSAL (${seat.key} seat):\n${JSON.stringify(proposal, null, 2)}`,
      { label: `critique:${seat.key}`, phase: 'Critique', schema: CRITIQUE },
    ).then(critique => ({ seat: seat.key, proposal, critique })),
)

const survivors = reviewed.filter(Boolean)
if (survivors.length === 0) throw new Error('All three proposals failed to complete; nothing to synthesize')
if (survivors.length < SEATS.length) log(`Only ${survivors.length} of ${SEATS.length} proposals completed; synthesizing from those`)

phase('Synthesize')
const card = await agent(
  `${CONTEXT}\n\nYou are the design lead. Below are independent proposals for the feature "${feature}" ` +
    `(milestone ${milestone}), each with a critic's findings. Write ONE design card in Markdown, following the template ` +
    'in WORKFLOW.md section 3 exactly (same headings). Build on the strongest proposal, graft the ideas the critics ' +
    'marked worth keeping from the others, and resolve every listed violation or drop the offending part. Keep it to ' +
    'one screen. After the card, add a short "Rejected alternatives" list (one line each, with the reason) and an ' +
    '"Open questions for the director" list containing only decisions of taste or scope. Return only the Markdown.\n\n' +
    JSON.stringify(survivors, null, 2),
  { label: 'design card', phase: 'Synthesize' },
)

return card
