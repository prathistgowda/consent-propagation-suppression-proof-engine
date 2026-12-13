export const DEFAULT_INPUT = Object.freeze({
  consentSource: 'email-unsubscribe',
  consentChannelScope: 'channel-specific',
  channel: 'email',
  identityScope: 'profile',
  consentFragment: 'crm',
  journeyIdentity: 'crm',
  identityLinked: true,
  mergeWinner: 'latest-opt-out',
  propagationLatencyMinutes: 5,
  consentChangeMinute: 30,
  waitMinutes: 120,
  branch: 'standard',
  retryCount: 0,
  channelSwitch: false,
  targetChannel: 'push',
  preSendGate: 'before-each-send',
  exitCriteria: 'listening',
  suppressionCheck: 'pre-send',
  suppressionIdentity: 'crm',
  fallbackChannel: 'none',
  fallbackConsentChecked: true,
  cjaDatasets: ['journey-step', 'message-feedback', 'email-tracking', 'suppression-log']
});

const CHANNEL_IDENTITY = { email: 'email-hash', push: 'ecid', sms: 'phone' };
const DATASETS = ['journey-step', 'message-feedback', 'email-tracking', 'suppression-log'];

function finding(severity, code, title, detail, fix, impact) {
  return { severity, code, title, detail, fix, impact };
}

export function evaluate(raw = {}) {
  const input = { ...DEFAULT_INPUT, ...raw, cjaDatasets: [...(raw.cjaDatasets ?? DEFAULT_INPUT.cjaDatasets)] };
  const findings = [];
  const sendMinute = Number(input.waitMinutes) + Number(input.retryCount) * 15 + (input.channelSwitch ? 10 : 0);
  const effectiveMinute = Number(input.consentChangeMinute) + Number(input.propagationLatencyMinutes);
  const propagatedBeforeSend = effectiveMinute <= sendMinute;
  const activeChannel = input.channelSwitch ? input.targetChannel : input.channel;
  const consentAppliesToActiveChannel = input.consentChannelScope === 'global' || activeChannel === input.channel;

  let identityMatches = false;
  if (input.identityScope === 'idSpecific') {
    identityMatches = input.consentFragment === CHANNEL_IDENTITY[input.channel];
    if (!identityMatches) findings.push(finding('critical','IDSPECIFIC_MISMATCH','idSpecific consent does not match the sending identity',`Consent is stored on ${input.consentFragment}, but ${input.channel} sends against ${CHANNEL_IDENTITY[input.channel]}.`,'Store/check consent against the exact channel identity, or use a governed profile-level policy where appropriate.','AJO can send even though the customer opted out.'));
  } else {
    identityMatches = input.consentFragment === input.journeyIdentity || input.identityLinked;
    if (!identityMatches) findings.push(finding('critical','WRONG_FRAGMENT','Consent landed on an unlinked fragment',`Consent fragment ${input.consentFragment} is not linked to journey identity ${input.journeyIdentity}.`,'Fix identity linking/namespace priority and test anonymous-to-known transitions.','Profile lookup returns a different fragment with stale opt-in.'));
  }

  const mergeBlocks = input.mergeWinner === 'stale-opt-in';
  if (mergeBlocks) findings.push(finding('critical','MERGE_STALE_WINNER','Merge policy keeps a stale opt-in winner','The graph may be linked, but attribute arbitration still returns opt-in after the newer opt-out.','Use timestamp/source-priority rules that cannot let stale consent win; prove winner selection in sandbox.','Every downstream gate reads the wrong permission state.'));
  if (!propagatedBeforeSend) findings.push(finding('high','PROPAGATION_DELAY','Consent is not effective before send',`Opt-out captured at minute ${input.consentChangeMinute}, effective at ${effectiveMinute}, send attempted at ${sendMinute}.`,'Reduce ingestion/profile latency, add a hold window, or re-check at the last responsible moment.','A technically correct gate still reads stale state.'));
  if (input.preSendGate === 'entry-only') findings.push(finding('critical','ENTRY_ONLY_GATE','Entry eligibility is treated as live permission','The journey checked consent only at entry, before the mid-journey opt-out.','Add a pre-send consent gate after waits, branches, retries, and channel switches.','Wednesday unsubscribe, Friday send.'));
  if (input.preSendGate === 'after-wait-only' && (input.retryCount > 0 || input.channelSwitch)) findings.push(finding('high','GATE_TIMING_GAP','Gate does not cover retry/channel-switch sends','The gate ran after the wait but not immediately before the final attempt.','Move/repeat the gate before every send attempt and channel switch.','Retry or fallback bypasses the last consent check.'));
  if (input.preSendGate === 'none') findings.push(finding('critical','NO_PRE_SEND_GATE','No pre-send consent gate','No execution-time permission check exists.','Add a governed pre-send gate with explicit unknown/empty-value handling.','Suppression depends on entry state only.'));
  if (input.exitCriteria === 'none') findings.push(finding('medium','NO_EXIT_LISTENER','No exit criteria listen for consent change','The journey cannot exit early when permission changes during a wait.','Add listening exit criteria where supported, plus a pre-send gate as defence in depth.','Profiles remain in journey longer and rely on one final check.'));
  if (input.channelSwitch && !consentAppliesToActiveChannel) findings.push(finding('medium','CHANNEL_SWITCH_SCOPE','Channel switch changes consent scope',`${input.channel} opt-out is channel-specific; ${activeChannel} needs its own permission proof.`,'Check target-channel consent explicitly; do not assume email permission transfers to push/SMS.','A lawful switch can still look like evasion without target-channel proof.'));
  if (input.channelSwitch && consentAppliesToActiveChannel && input.consentChannelScope === 'global') findings.push(finding('high','GLOBAL_OPT_OUT_SWITCH','Global opt-out follows the channel switch','Switching channel does not escape a global preference.','Apply global consent across channels and suppress fallback sends.','Fallback becomes a compliance breach.'));

  const suppressionIdentityMatches = input.suppressionIdentity === input.journeyIdentity || input.identityLinked;
  if (input.suppressionCheck !== 'none' && !suppressionIdentityMatches) findings.push(finding('critical','SUPPRESSION_IDENTITY_MISS','Suppression list identity does not match journey identity',`Suppression key ${input.suppressionIdentity} cannot match ${input.journeyIdentity}.`,'Normalize suppression keys to the journey identity namespace and reconcile counts.','Suppression exists, but never matches the person being sent to.'));
  if (input.suppressionCheck === 'entry-only') findings.push(finding('high','SUPPRESSION_ENTRY_ONLY','Suppression checked only at entry','New opt-outs after entry are invisible to the send step.','Check suppression immediately before send.','Mid-journey opt-out is missed.'));
  if (input.suppressionCheck === 'none') findings.push(finding('medium','NO_SUPPRESSION_CHECK','No suppression-list check','Consent gate is the only defence.','Add an independent suppression check with identity reconciliation.','Single-point failure.'));

  const gateCoversFinalAttempt = input.preSendGate === 'before-each-send' || (input.preSendGate === 'after-wait-only' && input.retryCount === 0 && !input.channelSwitch);
  const exitCovers = input.exitCriteria === 'listening';
  const suppressionCovers = input.suppressionCheck === 'pre-send' && suppressionIdentityMatches;
  const stateReadable = propagatedBeforeSend && identityMatches && !mergeBlocks;
  const primarySuppressed = consentAppliesToActiveChannel && stateReadable && (gateCoversFinalAttempt || exitCovers || suppressionCovers);

  let decision = primarySuppressed ? 'SUPPRESS' : 'SEND';
  let sentChannel = primarySuppressed ? null : activeChannel;
  if (primarySuppressed && input.fallbackChannel !== 'none') {
    if (!input.fallbackConsentChecked) {
      decision = 'SEND'; sentChannel = input.fallbackChannel;
      findings.push(finding('critical','FALLBACK_UNCHECKED','Fallback channel sends without consent check',`Primary ${activeChannel} was suppressed, then ${input.fallbackChannel} sent unchecked.`,'Gate fallback channels with the same consent/suppression proof.','Suppression is bypassed by design.'));
    } else if (input.consentChannelScope === 'global') {
      findings.push(finding('low','FALLBACK_GLOBAL_BLOCKED','Fallback correctly blocked by global opt-out','Fallback consent check respected global scope.','Keep global-scope tests in regression suite.','No bypass.'));
    }
  }

  const missingDatasets = DATASETS.filter(d => !input.cjaDatasets.includes(d));
  if (missingDatasets.length) findings.push(finding(missingDatasets.length > 1 ? 'high' : 'medium','CJA_PROOF_GAP','CJA proof chain is incomplete',`Missing: ${missingDatasets.join(', ')}.`,'Join journey-step, message-feedback, channel tracking, and suppression evidence on stable IDs.','You may suppress correctly but cannot prove it.'));
  if (decision === 'SUPPRESS' && missingDatasets.length >= 2) decision = 'HOLD';

  const penalty = findings.reduce((sum,f)=>sum+({critical:24,high:15,medium:8,low:3}[f.severity]||0),0);
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const readiness = decision === 'SEND' && consentAppliesToActiveChannel ? 'FAIL' : score >= 85 ? 'PASS' : score >= 60 ? 'WARN' : 'FAIL';
  const timeline = [
    { minute: 0, stage: 'Journey entry', detail: `Maya enters on ${input.journeyIdentity}; entry eligibility snapshot taken.` },
    { minute: Number(input.consentChangeMinute), stage: 'Consent capture', detail: `${input.consentSource} records opt-out on ${input.consentFragment} (${input.identityScope}).` },
    { minute: effectiveMinute, stage: 'Profile effective', detail: propagatedBeforeSend ? 'Consent state is readable before send.' : 'Consent state is still propagating at send time.' },
    { minute: sendMinute, stage: 'AJO gate / send attempt', detail: `${input.preSendGate} gate; exit=${input.exitCriteria}; suppression=${input.suppressionCheck}; active channel=${activeChannel}.` },
    { minute: sendMinute + 1, stage: 'Channel outcome', detail: decision === 'SEND' ? `Sent on ${sentChannel}.` : decision === 'SUPPRESS' ? 'Suppressed before channel send.' : 'Held because proof is incomplete.' },
    { minute: sendMinute + 60, stage: 'CJA proof', detail: missingDatasets.length ? `Proof gap: ${missingDatasets.join(', ')}.` : 'Journey, feedback, tracking, and suppression evidence reconcile.' }
  ].sort((a,b)=>a.minute-b.minute);

  const evidence = [
    { layer: 'Capture', question: 'Was opt-out recorded with source/time/identity?', status: identityMatches ? 'PASS' : 'FAIL' },
    { layer: 'Profile', question: 'Did merge policy return the newest consent?', status: mergeBlocks ? 'FAIL' : propagatedBeforeSend ? 'PASS' : 'WARN' },
    { layer: 'AJO gate', question: 'Was consent checked before the final attempt?', status: gateCoversFinalAttempt || exitCovers ? 'PASS' : 'FAIL' },
    { layer: 'Suppression', question: 'Did suppression identity match?', status: suppressionCovers ? 'PASS' : 'FAIL' },
    { layer: 'CJA proof', question: 'Can suppression/send be reconciled?', status: missingDatasets.length ? 'WARN' : 'PASS' }
  ];
  return { input, score, readiness, decision, sentChannel, activeChannel, sendMinute, effectiveMinute, propagatedBeforeSend, identityMatches, primarySuppressed, missingDatasets, findings, timeline, evidence };
}

export const PRESETS = [
  { id:'clean-suppressed', name:'Clean opt-out suppressed', input:{} },
  { id:'entry-only', name:'Entry-only check sends', input:{ preSendGate:'entry-only', exitCriteria:'none', suppressionCheck:'entry-only' } },
  { id:'wrong-fragment', name:'Consent on wrong fragment', input:{ consentFragment:'ecid', journeyIdentity:'crm', identityLinked:false, suppressionIdentity:'ecid' } },
  { id:'idspecific-mismatch', name:'idSpecific mismatch', input:{ identityScope:'idSpecific', consentFragment:'crm', suppressionCheck:'none', exitCriteria:'none' } },
  { id:'merge-stale', name:'Merge stale winner', input:{ mergeWinner:'stale-opt-in', suppressionCheck:'none', exitCriteria:'none' } },
  { id:'propagation-delay', name:'Propagation delay', input:{ propagationLatencyMinutes:180, waitMinutes:60, suppressionCheck:'none', exitCriteria:'none' } },
  { id:'retry-after-optout', name:'Retry after opt-out', input:{ preSendGate:'after-wait-only', exitCriteria:'none', suppressionCheck:'entry-only', retryCount:2 } },
  { id:'channel-switch', name:'Channel switch email → push', input:{ channelSwitch:true, targetChannel:'push', consentChannelScope:'global', preSendGate:'after-wait-only', exitCriteria:'none', suppressionCheck:'entry-only' } },
  { id:'suppression-miss', name:'Suppression identity miss', input:{ preSendGate:'none', exitCriteria:'none', suppressionCheck:'pre-send', suppressionIdentity:'phone', identityLinked:false, consentFragment:'crm' } },
  { id:'proof-gap', name:'Proof gap in CJA', input:{ cjaDatasets:['journey-step'] } }
];
export function presetById(id){ return PRESETS.find(p=>p.id===id); }
