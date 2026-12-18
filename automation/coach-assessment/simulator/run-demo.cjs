'use strict';

// Executes the pilot Apps Script end-to-end against the mocked Google
// services, then writes the resulting workbook state, coach email, admin
// alerts and a pass/fail demo report into ../demo-output.

const fs = require('fs');
const path = require('path');

const here = __dirname;
const codePath = path.join(here, '..', 'Code.gs');
const outputDir = path.join(here, '..', 'demo-output');

const mocks = require('./gas-mocks.cjs');

const source = fs.readFileSync(codePath, 'utf8');
const factory = new Function(
  'SpreadsheetApp', 'FormApp', 'MailApp', 'PropertiesService', 'ScriptApp',
  'LockService', 'Session', 'Utilities', 'Logger',
  source + '\n;return {setupPilot, runPilotNow, checkDueClasses, onAssessmentSubmit};',
);
const api = factory(
  mocks.SpreadsheetApp, mocks.FormApp, mocks.MailApp, mocks.PropertiesService,
  mocks.ScriptApp, mocks.LockService, mocks.Session, mocks.Utilities, mocks.Logger,
);

const results = [];
function check(name, condition, detail) {
  results.push({ name, pass: Boolean(condition), detail: detail || '' });
  console.log((condition ? 'PASS' : 'FAIL') + '  ' + name + (detail ? ' -- ' + detail : ''));
}

function coachSubmission(playerId, playerName, overrides) {
  const fields = Object.assign({
    Class_ID: 'GB-CLASS-001',
    Class_Instance_ID: 'GB-TEST-001',
    Class_Date: '2026-12-20',
    Class_Start_Time: '16:00',
    Class_End_Time: '17:00',
    Coach_ID: 'COACH-001',
    Coach_Name: 'Test Coach',
    Team_ID: 'TEAM-001',
    Player_ID: playerId,
    Player_Name: playerName,
    Attendance_Status: 'Present',
    Effort: '4',
    Discipline_Focus: '4',
    Passing: '4',
    Dribbling: '3',
    Shooting: '4',
    Ball_Control: '4',
    Strengths_Observed: 'Strong first touch under pressure.',
    Areas_To_Improve: 'Keep the head up while dribbling.',
    Coach_Comments: 'Completed the full session enthusiastically.',
    Fitness_Test_Due: 'Yes',
    Fitness_Test_Name: 'Yo-Yo Endurance Test',
    Fitness_Result: 'Level 12.3',
    Sprint_Test_Due: 'No',
    Sprint_Distance_m: '',
    Sprint_Time_seconds: '',
    Coach_Submission_Confirmation: 'I confirm this assessment is accurate to the best of my observation.',
  }, overrides || {});
  return fields;
}

const submissions = [
  coachSubmission('PLAYER-001', 'Test Player 1', { Effort: '5', Dribbling: '4' }),
  coachSubmission('PLAYER-002', 'Test Player 2', { Attendance_Status: 'Late', Effort: '3' }),
  coachSubmission('PLAYER-003', 'Test Player 3', {
    Attendance_Status: 'Absent',
    Effort: '1',
    Passing: '', Dribbling: '', Shooting: '', Ball_Control: '',
    Strengths_Observed: '', Areas_To_Improve: '',
    Coach_Comments: 'Absent; no technical ratings recorded for this session.',
    Fitness_Test_Name: 'Illinois Agility Run', Fitness_Result: '14.8 s',
  }),
  coachSubmission('PLAYER-004', 'Test Player 4', {
    Fitness_Test_Name: 'Standing Broad Jump', Fitness_Result: '1.95 m',
  }),
  coachSubmission('PLAYER-005', 'Test Player 5', { Effort: '4', Ball_Control: '5' }),
];

fs.mkdirSync(outputDir, { recursive: true });

// Step 1 -- Coach Agent setup: workbook, master form, prefilled links, triggers.
api.setupPilot();
const spreadsheetId = mocks.PropertiesService.getScriptProperties()
  .getProperty('GB_WORKBOOK_ID');
const spreadsheet = mocks.spreadsheets[spreadsheetId];
const formId = mocks.PropertiesService.getScriptProperties().getProperty('GB_FORM_ID');
const tracker = spreadsheet.getSheetByName('TEST_5_PLAYERS');
const trackerRows = tracker.getDataRange().getDisplayValues();

check('setupPilot created the pilot workbook with all master tabs',
  spreadsheet.getSheetByName('PERFORMANCE_REPORTS') && spreadsheet.getSheetByName('AUTOMATION_LOG'));
check('One reusable master form was created',
  formId && formId.indexOf('SIM-FORM-') === 0, formId);
check('Five separate prefilled links were generated (one per player)',
  trackerRows.slice(1).length === 5 &&
  trackerRows.slice(1).every((row) => row[11].indexOf(formId) >= 0 && row[11].indexOf('entry.') >= 0));
check('Coach email addresses were bound to the signed-in admin account',
  trackerRows.slice(1).every((row) => row[7] === mocks.ADMIN_EMAIL));
check('Fitness due / sprint not due flags carried into each pilot row',
  trackerRows.slice(1).every((row) => row[14] === 'Yes' && row[15] === 'No'));
check('FORM_TRACKER holds one pending row per player before class end',
  spreadsheet.getSheetByName('FORM_TRACKER').getLastRow() === 6);

// Step 2 -- time gate: scheduled class end (2026-12-20 17:00) is in the future.
const emailCountBeforeGate = mocks.OUTBOX.length;
api.checkDueClasses();
check('Scheduler poll before the class end time sends nothing',
  mocks.OUTBOX.length === emailCountBeforeGate,
  'checkDueClasses ran while the class is still scheduled');

// Step 3 -- class-end trigger: exactly one email with all five links.
api.runPilotNow();
check('Class-end trigger sent exactly one email',
  mocks.OUTBOX.length === 1, 'outbox size: ' + mocks.OUTBOX.length);
const coachMail = mocks.OUTBOX[0];
check('Coach email went to the assigned coach inbox only',
  coachMail.to === mocks.ADMIN_EMAIL, coachMail.to);
check('Coach email subject follows EMAIL_TEMPLATE',
  coachMail.subject ===
    'Golden Boots | Post-class assessment required | 2026-12-20 | Pilot Team', coachMail.subject);
check('Coach email contains all five player-specific links',
  submissions.every((submission) => coachMail.body.indexOf(submission.Player_Name) >= 0) &&
  (coachMail.body.match(/entry\./g) || []).length >= 5);
check('TEST_5_PLAYERS email status flipped to Sent for all rows',
  tracker.getDataRange().getDisplayValues().slice(1).every((row) => row[12] === 'Sent'));
check('CLASS_SCHEDULE class status advanced to Completed',
  spreadsheet.getSheetByName('CLASS_SCHEDULE').getDataRange().getDisplayValues()[1][14] === 'Completed');

// Step 4 -- duplicate send prevention.
api.runPilotNow();
check('A repeated class-end trigger does not send a second email',
  mocks.OUTBOX.length === 1,
  'duplicate trigger logged and skipped');

// Step 5 -- coach submissions flow into the assessment tabs.
submissions.forEach((fields, index) => {
  api.onAssessmentSubmit({ response: mocks.buildFormResponse(index + 1, fields) });
});

const attendanceRows = spreadsheet.getSheetByName('ATTENDANCE').getDataRange().getDisplayValues();
check('Five attendance records were captured (one per player)',
  attendanceRows.length === 6, 'rows: ' + attendanceRows.length);
check('Attendance statuses recorded as submitted (Present/Late/Absent)',
  ['Present', 'Late', 'Absent'].every((status) =>
    attendanceRows.slice(1).some((row) => row[9] === status)));

const technicalRows = spreadsheet.getSheetByName('TECHNICAL_ASSESSMENT').getDataRange().getDisplayValues();
check('Technical assessment ratings were stored for assessed players',
  technicalRows.length === 6 &&
  technicalRows[1][5] === '4' && technicalRows[1][7] === '4' &&
  technicalRows[3][5] === '' /* absent player left technical ratings blank */,
  'rows: ' + technicalRows.length);
const physicalRows = spreadsheet.getSheetByName('PHYSICAL_ASSESSMENT_RESULTS').getDataRange().getDisplayValues();
check('Physical assessment results captured for the scheduled fitness test',
  physicalRows.length === 6 &&
  physicalRows.slice(1).every((row) => row[6] && row[6].length > 0));
const fitnessRows = spreadsheet.getSheetByName('FITNESS_ASSESSMENT').getDataRange().getDisplayValues();
check('Fitness results mapped to protocol columns (endurance/agility/power)',
  fitnessRows[1][6] === 'Level 12.3' && fitnessRows[3][8] === '14.8 s' && fitnessRows[4][10] === '1.95 m');

const sprintRows = spreadsheet.getSheetByName('SPRINT_ASSESSMENT').getDataRange().getDisplayValues();
check('Sprint tab stays empty when no sprint test is scheduled',
  sprintRows.length === 1);

const reports = spreadsheet.getSheetByName('PERFORMANCE_REPORTS').getDataRange().getDisplayValues();
check('Performance Agent produced one report per submitted player',
  reports.length === 6, 'rows: ' + reports.length);
const playerPerf = spreadsheet.getSheetByName('PLAYER_PERFORMANCE').getDataRange().getDisplayValues();
check('PLAYER_PERFORMANCE holds the latest record for each player',
  playerPerf.length === 6 &&
  playerPerf.slice(1).every((row) => row[10].indexOf('RPT-GB-TEST-001-') === 0));
check('Technical averages computed by the Performance Agent',
  playerPerf[1][6] === '4' && playerPerf[2][6] === '3.75' && playerPerf[3][6] === '', 'sample averages: ' +
    playerPerf.slice(1).map((row) => row[6]).join(','));
check('Submission status recorded for every player',
  tracker.getDataRange().getDisplayValues().slice(1).every((row) => row[13] === 'Submitted'));

// Step 6 -- duplicate submission prevention (same player/class pair).
const reportsBeforeDuplicate = reports.length;
api.onAssessmentSubmit({ response: mocks.buildFormResponse(6, submissions[0]) });
check('A duplicate form submission is skipped, not double-recorded',
  spreadsheet.getSheetByName('PERFORMANCE_REPORTS').getLastRow() === reportsBeforeDuplicate &&
  spreadsheet.getSheetByName('ATTENDANCE').getLastRow() === 6,
  'rows unchanged: ' + spreadsheet.getSheetByName('PERFORMANCE_REPORTS').getLastRow());

// Step 7 -- invalid submission: tampered Player_ID must fail and alert admin.
let tamperedThrew = false;
try {
  api.onAssessmentSubmit({
    response: mocks.buildFormResponse(7,
      coachSubmission('PLAYER-999', 'Unknown Player')),
  });
} catch (error) {
  tamperedThrew = true;
}
check('Tampered system fields are rejected by the submission validator',
  tamperedThrew);
check('Rejection was logged and an admin alert email was sent',
  mocks.OUTBOX.length >= 2 &&
  mocks.OUTBOX[mocks.OUTBOX.length - 1].subject.indexOf('Golden Boots ALERT') === 0 &&
  spreadsheet.getSheetByName('AUTOMATION_LOG').getDataRange().getDisplayValues()
    .slice(1).some((row) => row[5] === 'FAILED'));

// Step 8 -- persist the demonstration evidence.
['TEST_5_PLAYERS', 'FORM_TRACKER', 'CLASS_SCHEDULE', 'EXTRA_CLASSES', 'PLAYER_ROSTER',
  'ATTENDANCE', 'TECHNICAL_ASSESSMENT', 'FITNESS_ASSESSMENT', 'PHYSICAL_ASSESSMENT_RESULTS',
  'SPRINT_ASSESSMENT', 'PERFORMANCE_REPORTS', 'PLAYER_PERFORMANCE', 'AUTOMATION_LOG',
  'START_HERE'].forEach((name) => {
  fs.writeFileSync(path.join(outputDir, name + '.csv'), mocks.sheetToCsv(spreadsheet.getSheetByName(name)) + '\n');
});

fs.writeFileSync(path.join(outputDir, 'coach-email.md'),
  '# Coach assessment email (captured from the simulated Gmail transport)\n\n' +
  '**To:** ' + coachMail.to + '\n\n**Subject:** ' + coachMail.subject + '\n\n```\n' +
  coachMail.body + '\n```\n');

const alertMail = mocks.OUTBOX[1];
fs.writeFileSync(path.join(outputDir, 'admin-alert-email.md'),
  '# Admin alert email (invalid submission attempt)\n\n' +
  '**To:** ' + alertMail.to + '\n\n**Subject:** ' + alertMail.subject + '\n\n```\n' +
  alertMail.body + '\n```\n');

const failed = results.filter((entry) => !entry.pass);
const report = [
  '# Golden Boots – coach assessment pilot: end-to-end demo run',
  '',
  'Executed: ' + new Date().toISOString(),
  'Runtime: Apps Script Code.gs driven by the local Google-service mocks in ' +
    '`automation/coach-assessment/simulator/` (no network access required).',
  '',
  'The same Code.gs is deployed unchanged to script.google.com for the live',
  'Google-connected run; see automation/coach-assessment/README.md.',
  '',
  '## Result: ' + (failed.length === 0 ? 'ALL CHECKS PASSED' : failed.length + ' CHECK(S) FAILED'),
  '',
  '| # | Check | Result |',
  '|---|-------|--------|',
].concat(results.map((entry, index) =>
  '| ' + (index + 1) + ' | ' + entry.name + ' | ' + (entry.pass ? 'PASS' : 'FAIL') + ' |'))
  .concat(['', '## Events captured in AUTOMATION_LOG', ''])
  .concat(spreadsheet.getSheetByName('AUTOMATION_LOG').getDataRange().getDisplayValues()
    .slice(1).map((row) => '- `' + row[4] + '` / `' + row[5] + '` -- ' + row[6]))
  .concat([''])
  .join('\n');
fs.writeFileSync(path.join(outputDir, 'demo-report.md'), report);

mocks.LOG_LINES.forEach((line) => console.log('[gas] ' + line));
console.log('\nDemo artifacts written to ' + outputDir);
if (failed.length > 0) {
  process.exitCode = 1;
}
