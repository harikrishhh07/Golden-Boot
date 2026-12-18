/**
 * Golden Boots Academy – Coach Assessment Pilot
 * Google Apps Script
 *
 * Implements the full 10-requirement pilot from the master workbook spec:
 *   1.  Coach Agent schedule monitoring (checkDueClasses every 5 min)
 *   2.  Automatic trigger at scheduled class end time
 *   3.  One reusable master Google Form (MASTER_FORM_TEMPLATE spec)
 *   4.  Five prefilled player-specific form links
 *   5.  One email to the assigned coach with all five links
 *   6.  Coach submission workflow (attendance / technical / fitness / sprint / observations)
 *   7.  Physical Assessment capture (PHYSICAL_ASSESSMENT_RESULTS + FITNESS_ASSESSMENT)
 *   8.  Performance Agent: analyse submissions, update PLAYER_PERFORMANCE
 *   9.  PERFORMANCE_REPORTS + FORM_TRACKER submission tracking
 *  10.  Duplicate prevention, AUTOMATION_LOG, admin alert emails
 *
 * Deploy:
 *   1. script.new → paste this file → Save
 *   2. Run setupPilot() → approve Google Sheets / Forms / Gmail permissions
 *   3. Run runPilotNow() → email arrives with 5 prefilled links
 *   4. Submit each form link → check workbook tabs for results
 */

// ---------------------------------------------------------------------------
// CONFIG
// ---------------------------------------------------------------------------

var CONFIG = {
  timezone: 'Asia/Dubai',
  classInstanceId: 'GB-TEST-001',
  classId: 'GB-CLASS-001',
  classDate: '2026-12-20',      // plain string – never a Date object in seed data
  classStartTime: '16:00',
  classEndTime: '17:00',
  coachId: 'COACH-001',
  coachName: 'Test Coach',
  teamId: 'TEAM-001',
  teamName: 'Pilot Team',
  fitnessTestDue: 'Yes',
  sprintTestDue: 'No',
  pollMinutes: 5,
  workbookProperty: 'GB_WORKBOOK_ID',
  formProperty: 'GB_FORM_ID',
  formItemIdsProperty: 'GB_FORM_ITEM_IDS',
  adminEmailProperty: 'GB_ADMIN_EMAIL',
};

// ---------------------------------------------------------------------------
// WORKBOOK SCHEMA  (tab name → header row)
// ---------------------------------------------------------------------------

var SCHEMA = {
  START_HERE: ['Item', 'Details'],
  CLASS_SCHEDULE: [
    'Class_ID', 'Class_Name', 'Weekday', 'Start_Time', 'End_Time', 'Location',
    'Coach_ID', 'Coach_Name', 'Team_ID', 'Team_Name', 'Age_Group',
    'Training_Type', 'Start_Date', 'End_Date', 'Status', 'Notes',
  ],
  EXTRA_CLASSES: [
    'Extra_Class_ID', 'Class_Name', 'Date', 'Start_Time', 'End_Time', 'Location',
    'Coach_ID', 'Coach_Name', 'Team_ID', 'Team_Name', 'Age_Group',
    'Training_Type', 'Status', 'Notify_Coach_Parent_Student', 'Notes',
  ],
  PLAYER_ROSTER: [
    'Player_ID', 'Player_Name', 'Date_of_Birth', 'Age_Group', 'Team_ID',
    'Team_Name', 'Assigned_Coach_ID', 'Assigned_Coach_Name', 'Parent_Name',
    'Parent_Email', 'Parent_Phone', 'Student_Email_or_Phone',
    'Notification_Preference', 'Status',
  ],
  TEST_5_PLAYERS: [
    'Class_Instance_ID', 'Class_ID', 'Class_Date', 'Start_Time', 'End_Time',
    'Coach_ID', 'Coach_Name', 'Coach_Email', 'Team_ID', 'Player_ID',
    'Player_Name', 'Prefilled_Form_Link', 'Email_Status', 'Submission_Status',
    'Fitness_Test_Due', 'Sprint_Test_Due', 'Class_Status',
  ],
  ATTENDANCE: [
    'Attendance_Record_ID', 'Class_Instance_ID', 'Class_Type',
    'Class_ID_or_Extra_ID', 'Class_Date', 'Coach_ID', 'Team_ID', 'Player_ID',
    'Player_Name', 'Attendance_Status', 'Class_Outcome', 'Session_Notes',
    'Marked_At',
  ],
  FITNESS_ASSESSMENT: [
    'Assessment_ID', 'Class_Instance_ID', 'Assessment_Date', 'Player_ID',
    'Player_Name', 'Endurance_Test', 'Endurance_Result', 'Agility_Test',
    'Agility_Result', 'Explosive_Power_Test', 'Explosive_Power_Result',
    'Balance_Result', 'Coordination_Result', 'Flexibility_Mobility_Result',
    'Coach_ID', 'Notes',
  ],
  SPRINT_ASSESSMENT: [
    'Assessment_ID', 'Class_Instance_ID', 'Assessment_Date', 'Player_ID',
    'Player_Name', 'Sprint_10m_Seconds', 'Sprint_20m_Seconds',
    'Acceleration_Notes', 'Speed_Notes', 'Coach_ID', 'Notes',
  ],
  TECHNICAL_ASSESSMENT: [
    'Assessment_ID', 'Class_Instance_ID', 'Assessment_Date', 'Player_ID',
    'Player_Name', 'Passing', 'First_Touch', 'Ball_Control', 'Dribbling',
    'Shooting', 'Tackling', 'Other_Skill', 'Scale_or_Rubric', 'Coach_ID',
    'Notes',
  ],
  TRAINING_LOAD_RECOVERY: [
    'Record_ID', 'Class_Instance_ID', 'Class_Date', 'Player_ID', 'Player_Name',
    'Session_Duration_Min', 'RPE_1_to_10', 'Fatigue', 'Soreness',
    'Sleep_Quality', 'Pain_or_Discomfort', 'Recovery_Notes', 'Coach_ID',
  ],
  MATCH_PERFORMANCE: [
    'Match_Record_ID', 'Match_ID', 'Match_Date', 'Player_ID', 'Player_Name',
    'Team_ID', 'Position', 'Minutes_Played', 'Match_Observations',
    'Technical_Contribution', 'Coach_ID', 'Notes',
  ],
  PERFORMANCE_REPORTS: [
    'Report_ID', 'Player_ID', 'Player_Name', 'Reporting_Period',
    'Generated_Date', 'Fitness_Summary', 'Sprint_Summary',
    'Technical_Summary', 'Training_Load_Recovery_Summary', 'Match_Summary',
    'Development_Insights', 'Report_Status', 'Parent_Visible', 'Coach_Visible',
  ],
  PHYSICAL_ASSESSMENT_RESULTS: [
    'Assessment_ID', 'Class_Instance_ID', 'Assessment_Date', 'Player_ID',
    'Player_Name', 'Test_Name', 'Result_and_Unit', 'Coach_ID', 'Notes',
  ],
  FORM_TRACKER: [
    'Class_Instance_ID', 'Player_ID', 'Form_ID', 'Response_ID', 'Form_Link',
    'Email_Status', 'Submission_Status', 'Updated_At',
  ],
  PLAYER_PERFORMANCE: [
    'Player_ID', 'Player_Name', 'Latest_Class_Instance_ID',
    'Latest_Assessment_Date', 'Attendance_Status', 'Effort',
    'Technical_Average', 'Fitness_Summary', 'Sprint_Summary',
    'Development_Insights', 'Report_ID', 'Updated_At',
  ],
  AUTOMATION_LOG: [
    'Log_ID', 'Timestamp', 'Class_Instance_ID', 'Player_ID', 'Event', 'Status',
    'Details', 'Email_To', 'Form_Link',
  ],
};

// ---------------------------------------------------------------------------
// FORM FIELD NAMES  (match MASTER_FORM_TEMPLATE exactly)
// ---------------------------------------------------------------------------

var F = {
  CLASS_ID: 'Class_ID',
  CLASS_INSTANCE_ID: 'Class_Instance_ID',
  CLASS_DATE: 'Class_Date',
  CLASS_START_TIME: 'Class_Start_Time',
  CLASS_END_TIME: 'Class_End_Time',
  COACH_ID: 'Coach_ID',
  COACH_NAME: 'Coach_Name',
  TEAM_ID: 'Team_ID',
  PLAYER_ID: 'Player_ID',
  PLAYER_NAME: 'Player_Name',
  ATTENDANCE: 'Attendance_Status',
  EFFORT: 'Effort',
  DISCIPLINE: 'Discipline_Focus',
  PASSING: 'Passing',
  DRIBBLING: 'Dribbling',
  SHOOTING: 'Shooting',
  BALL_CONTROL: 'Ball_Control',
  STRENGTHS: 'Strengths_Observed',
  IMPROVEMENTS: 'Areas_To_Improve',
  COMMENTS: 'Coach_Comments',
  FITNESS_DUE: 'Fitness_Test_Due',
  FITNESS_NAME: 'Fitness_Test_Name',
  FITNESS_RESULT: 'Fitness_Result',
  SPRINT_DUE: 'Sprint_Test_Due',
  SPRINT_DISTANCE: 'Sprint_Distance_m',
  SPRINT_TIME: 'Sprint_Time_seconds',
  CONFIRMATION: 'Coach_Submission_Confirmation',
};

// ---------------------------------------------------------------------------
// PILOT FIXTURE  (5 synthetic players, one class)
// ---------------------------------------------------------------------------

var PILOT_PLAYERS = [
  { id: 'PLAYER-001', name: 'Test Player 1' },
  { id: 'PLAYER-002', name: 'Test Player 2' },
  { id: 'PLAYER-003', name: 'Test Player 3' },
  { id: 'PLAYER-004', name: 'Test Player 4' },
  { id: 'PLAYER-005', name: 'Test Player 5' },
];

// ---------------------------------------------------------------------------
// ENTRY POINTS
// ---------------------------------------------------------------------------

/**
 * One-time setup: creates the pilot workbook, master form, prefilled links,
 * seeds all tabs, and installs the time-based + form-submit triggers.
 * Run once; safe to re-run (idempotent).
 */
function setupPilot() {
  var props = PropertiesService.getScriptProperties();
  var adminEmail = Session.getEffectiveUser().getEmail();
  if (!adminEmail) {
    throw new Error('setupPilot: could not read the signed-in account email.');
  }
  props.setProperty(CONFIG.adminEmailProperty, adminEmail);

  // Create or reuse workbook
  var workbook;
  var workbookId = props.getProperty(CONFIG.workbookProperty);
  if (workbookId) {
    workbook = SpreadsheetApp.openById(workbookId);
    Logger.log('Reusing workbook: ' + workbook.getUrl());
  } else {
    workbook = SpreadsheetApp.create('Golden Boots – Coach Assessment Pilot');
    props.setProperty(CONFIG.workbookProperty, workbook.getId());
    Logger.log('Created workbook: ' + workbook.getUrl());
  }

  buildWorkbookSchema_(workbook, adminEmail);

  // Create or reuse master form
  var form;
  var formId = props.getProperty(CONFIG.formProperty);
  if (formId) {
    form = FormApp.openById(formId);
    Logger.log('Reusing form: ' + form.getPublishedUrl());
  } else {
    form = FormApp.create('Golden Boots – Post-Class Player Assessment');
    buildMasterForm_(form);
    props.setProperty(CONFIG.formProperty, form.getId());
    Logger.log('Created form: ' + form.getPublishedUrl());
  }

  form.setDestination(FormApp.DestinationType.SPREADSHEET, workbook.getId());
  form.setAcceptingResponses(true);
  form.setCollectEmail(false);
  form.setAllowResponseEdits(false);

  generatePilotLinks_(workbook, form, adminEmail);
  installTriggers_(form);
  writeInfoTab_(workbook, form, adminEmail);

  Logger.log('setupPilot complete.');
  Logger.log('Workbook: ' + workbook.getUrl());
  Logger.log('Form: ' + form.getPublishedUrl());
}

/**
 * Sends the coach email immediately (bypasses the time gate).
 * Use to demonstrate or re-test the pilot without waiting for 17:00 Dubai time.
 */
function runPilotNow() {
  processClassEnd_(CONFIG.classInstanceId, true);
}

/**
 * Installed as a time-based trigger every CONFIG.pollMinutes minutes.
 * Fires the email once the real class end time has passed.
 */
function checkDueClasses() {
  processClassEnd_(CONFIG.classInstanceId, false);
}

/**
 * Installed as a form-submit trigger on the master assessment form.
 * Processes each coach submission and updates the workbook.
 */
function onAssessmentSubmit(event) {
  if (!event || !event.response) {
    throw new Error('onAssessmentSubmit: missing form response in event.');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    handleSubmission_(event.response);
  } catch (err) {
    logAndAlert_(CONFIG.classInstanceId, '', 'FORM_SUBMISSION', 'FAILED', err, '', '');
    throw err;
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// WORKBOOK INITIALISATION
// ---------------------------------------------------------------------------

function buildWorkbookSchema_(workbook, adminEmail) {
  Object.keys(SCHEMA).forEach(function (tabName) {
    var sheet = workbook.getSheetByName(tabName);
    if (!sheet) {
      // Rename the default "Sheet1" to the first tab, then insert the rest
      if (tabName === 'START_HERE' && workbook.getSheets().length === 1) {
        sheet = workbook.getSheets()[0];
        sheet.setName(tabName);
      } else {
        sheet = workbook.insertSheet(tabName);
      }
    }
    var header = SCHEMA[tabName];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, header.length).setValues([header]);
      sheet.setFrozenRows(1);
    } else {
      var existing = sheet.getRange(1, 1, 1, header.length).getDisplayValues()[0];
      if (existing.join('|') !== header.join('|')) {
        throw new Error('Header mismatch on tab "' + tabName + '". Aborting to protect data.');
      }
    }
  });
  seedFixtureTabs_(workbook, adminEmail);
}

function seedFixtureTabs_(workbook, adminEmail) {
  // CLASS_SCHEDULE – store all values as plain strings
  var cs = workbook.getSheetByName('CLASS_SCHEDULE');
  if (cs.getLastRow() === 1) {
    cs.appendRow([
      CONFIG.classId, 'Synthetic Pilot Class', 'SAT',
      CONFIG.classStartTime, CONFIG.classEndTime,
      'Pilot Field', CONFIG.coachId, CONFIG.coachName,
      CONFIG.teamId, CONFIG.teamName,
      'U14', 'Training',
      CONFIG.classDate, CONFIG.classDate,
      'Scheduled', 'Synthetic test fixture',
    ]);
  }

  // EXTRA_CLASSES
  var ec = workbook.getSheetByName('EXTRA_CLASSES');
  if (ec.getLastRow() === 1) {
    ec.appendRow([
      'GB-EXTRA-001', 'Synthetic Pilot Class',
      CONFIG.classDate, CONFIG.classStartTime, CONFIG.classEndTime,
      'Pilot Field', CONFIG.coachId, CONFIG.coachName,
      CONFIG.teamId, CONFIG.teamName,
      'U14', 'Training', 'Scheduled', 'No', 'Synthetic test fixture',
    ]);
  }

  // PLAYER_ROSTER
  var roster = workbook.getSheetByName('PLAYER_ROSTER');
  if (roster.getLastRow() === 1) {
    PILOT_PLAYERS.forEach(function (p) {
      roster.appendRow([
        p.id, p.name, '', 'U14',
        CONFIG.teamId, CONFIG.teamName,
        CONFIG.coachId, CONFIG.coachName,
        '', '', '', '', 'Email', 'Active',
      ]);
    });
  }

  // TEST_5_PLAYERS
  var t5 = workbook.getSheetByName('TEST_5_PLAYERS');
  if (t5.getLastRow() === 1) {
    PILOT_PLAYERS.forEach(function (p) {
      t5.appendRow([
        CONFIG.classInstanceId, CONFIG.classId,
        CONFIG.classDate, CONFIG.classStartTime, CONFIG.classEndTime,
        CONFIG.coachId, CONFIG.coachName, adminEmail,
        CONFIG.teamId, p.id, p.name,
        '', 'Pending', 'Pending',
        CONFIG.fitnessTestDue, CONFIG.sprintTestDue, 'Scheduled',
      ]);
    });
  }
}

// ---------------------------------------------------------------------------
// MASTER FORM  (built once from MASTER_FORM_TEMPLATE spec)
// ---------------------------------------------------------------------------

function buildMasterForm_(form) {
  form
    .setTitle('Golden Boots – Post-Class Player Assessment')
    .setDescription(
      'Complete one submission for the player named in this form. ' +
      'Class and player details are prefilled. Submit one form per player. ' +
      'System-filled details are validated when submitted.'
    )
    .setConfirmationMessage('Assessment submitted. Thank you, Coach.')
    .setShowLinkToRespondAgain(false);

  var items = {};

  // — SYSTEM DETAILS —
  addSection_(form, 'SYSTEM DETAILS');
  [
    F.CLASS_ID, F.CLASS_INSTANCE_ID, F.CLASS_DATE,
    F.CLASS_START_TIME, F.CLASS_END_TIME,
    F.COACH_ID, F.COACH_NAME, F.TEAM_ID,
    F.PLAYER_ID, F.PLAYER_NAME,
  ].forEach(function (label) {
    items[label] = form.addTextItem()
      .setTitle(label)
      .setRequired(true)
      .setHelpText('System-prefilled. Do not edit – values are validated on submission.');
  });

  // — ATTENDANCE —
  addSection_(form, 'ATTENDANCE');
  items[F.ATTENDANCE] = form.addListItem()
    .setTitle(F.ATTENDANCE)
    .setChoiceValues(['Present', 'Absent', 'Late', 'Excused'])
    .setRequired(true);

  // — SESSION ASSESSMENT —
  addSection_(form, 'SESSION ASSESSMENT');
  items[F.EFFORT] = addScale_(form, F.EFFORT, true,
    '1 = Very low effort', '5 = Excellent effort');
  items[F.DISCIPLINE] = addScale_(form, F.DISCIPLINE, false,
    '1 = Needs improvement', '5 = Excellent focus');

  // — TECHNICAL SKILLS —
  addSection_(form, 'TECHNICAL SKILLS');
  [F.PASSING, F.DRIBBLING, F.SHOOTING, F.BALL_CONTROL].forEach(function (label) {
    items[label] = addScale_(form, label, false,
      '1 = Needs improvement', '5 = Excellent');
  });

  // — COACH OBSERVATIONS —
  addSection_(form, 'COACH OBSERVATIONS');
  [F.STRENGTHS, F.IMPROVEMENTS, F.COMMENTS].forEach(function (label) {
    items[label] = form.addParagraphTextItem()
      .setTitle(label)
      .setRequired(false);
  });

  // — PERIODIC FITNESS TEST —
  addSection_(form, 'PERIODIC FITNESS TEST');
  items[F.FITNESS_DUE] = form.addListItem()
    .setTitle(F.FITNESS_DUE)
    .setChoiceValues(['Yes', 'No'])
    .setRequired(true)
    .setHelpText('System-prefilled. Complete the fields below only when this is Yes.');
  items[F.FITNESS_NAME] = form.addTextItem()
    .setTitle(F.FITNESS_NAME)
    .setRequired(false)
    .setHelpText('Required when Fitness_Test_Due = Yes. Use the academy-approved test name.');
  items[F.FITNESS_RESULT] = form.addTextItem()
    .setTitle(F.FITNESS_RESULT)
    .setRequired(false)
    .setHelpText('Required when Fitness_Test_Due = Yes. Include the result value and unit.');

  // — PERIODIC SPRINT TEST —
  addSection_(form, 'PERIODIC SPRINT TEST');
  items[F.SPRINT_DUE] = form.addListItem()
    .setTitle(F.SPRINT_DUE)
    .setChoiceValues(['Yes', 'No'])
    .setRequired(true)
    .setHelpText('System-prefilled. Complete the fields below only when this is Yes.');
  items[F.SPRINT_DISTANCE] = form.addTextItem()
    .setTitle(F.SPRINT_DISTANCE)
    .setRequired(false)
    .setHelpText('Required when Sprint_Test_Due = Yes. Enter distance in metres (e.g. 10, 20).');
  items[F.SPRINT_TIME] = form.addTextItem()
    .setTitle(F.SPRINT_TIME)
    .setRequired(false)
    .setHelpText('Required when Sprint_Test_Due = Yes. Enter time in seconds.');

  // — SUBMISSION —
  addSection_(form, 'SUBMISSION');
  items[F.CONFIRMATION] = form.addCheckboxItem()
    .setTitle(F.CONFIRMATION)
    .setChoiceValues(['I confirm this assessment is accurate to the best of my observation.'])
    .setRequired(true);

  // Persist item IDs so prefill URL generation is reliable
  var idMap = {};
  Object.keys(items).forEach(function (key) {
    idMap[key] = items[key].getId();
  });
  PropertiesService.getScriptProperties()
    .setProperty(CONFIG.formItemIdsProperty, JSON.stringify(idMap));
}

function addSection_(form, title) {
  form.addSectionHeaderItem().setTitle(title);
}

function addScale_(form, title, required, lowLabel, highLabel) {
  return form.addScaleItem()
    .setTitle(title)
    .setBounds(1, 5)
    .setLabels(lowLabel, highLabel)
    .setRequired(required);
}

// ---------------------------------------------------------------------------
// PREFILLED LINK GENERATION
// ---------------------------------------------------------------------------

function generatePilotLinks_(workbook, form, adminEmail) {
  var t5 = workbook.getSheetByName('TEST_5_PLAYERS');
  var rows = t5.getDataRange().getValues();
  if (rows.length !== 6) {
    throw new Error('generatePilotLinks_: expected exactly 5 data rows in TEST_5_PLAYERS.');
  }

  var idMap = JSON.parse(
    PropertiesService.getScriptProperties().getProperty(CONFIG.formItemIdsProperty) || '{}'
  );
  var formItems = {};
  form.getItems().forEach(function (item) {
    formItems[item.getId()] = item;
  });

  rows.slice(1).forEach(function (row, i) {
    var playerId = String(row[9] || '');
    var playerName = String(row[10] || '');
    if (!playerId || !playerName) {
      throw new Error('generatePilotLinks_: missing player ID or name on row ' + (i + 2));
    }

    // Values to prefill – all stored as plain strings
    var prefillData = {};
    prefillData[F.CLASS_ID] = safeStr_(row[1]);
    prefillData[F.CLASS_INSTANCE_ID] = safeStr_(row[0]);
    prefillData[F.CLASS_DATE] = formatSheetDate_(row[2]);
    prefillData[F.CLASS_START_TIME] = formatSheetTime_(row[3]);
    prefillData[F.CLASS_END_TIME] = formatSheetTime_(row[4]);
    prefillData[F.COACH_ID] = safeStr_(row[5]);
    prefillData[F.COACH_NAME] = safeStr_(row[6]);
    prefillData[F.TEAM_ID] = safeStr_(row[8]);
    prefillData[F.PLAYER_ID] = playerId;
    prefillData[F.PLAYER_NAME] = playerName;
    prefillData[F.FITNESS_DUE] = safeStr_(row[14]);
    prefillData[F.SPRINT_DUE] = safeStr_(row[15]);

    var response = form.createResponse();
    Object.keys(prefillData).forEach(function (fieldName) {
      var itemId = idMap[fieldName];
      var item = itemId ? formItems[itemId] : findItemByTitle_(form, fieldName);
      if (!item) {
        throw new Error('generatePilotLinks_: form question not found: ' + fieldName);
      }
      var val = prefillData[fieldName];
      var itemResponse = item.getType() === FormApp.ItemType.LIST
        ? item.asListItem().createResponse(val)
        : item.asTextItem().createResponse(val);
      response.withItemResponse(itemResponse);
    });

    var link = response.toPrefilledUrl();
    t5.getRange(i + 2, 8).setValue(adminEmail);   // Coach_Email column
    t5.getRange(i + 2, 12).setValue(link);          // Prefilled_Form_Link column
    upsertFormTracker_(workbook, safeStr_(row[0]), playerId, form.getId(), link);
  });
}

function findItemByTitle_(form, title) {
  var found = form.getItems().filter(function (item) {
    return item.getTitle() === title;
  });
  return found.length > 0 ? found[0] : null;
}

// ---------------------------------------------------------------------------
// TRIGGERS
// ---------------------------------------------------------------------------

function installTriggers_(form) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['checkDueClasses', 'onAssessmentSubmit'].indexOf(t.getHandlerFunction()) >= 0) {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('checkDueClasses')
    .timeBased().everyMinutes(CONFIG.pollMinutes).create();
  ScriptApp.newTrigger('onAssessmentSubmit')
    .forForm(form).onFormSubmit().create();
  Logger.log('Triggers installed: checkDueClasses (every ' +
    CONFIG.pollMinutes + ' min) + onAssessmentSubmit.');
}

// ---------------------------------------------------------------------------
// COACH AGENT – CLASS END DETECTION & EMAIL (Requirement 1–5)
// ---------------------------------------------------------------------------

function processClassEnd_(classInstanceId, simulateEnd) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) { return; }
  try {
    var workbook = getWorkbook_();
    var t5 = workbook.getSheetByName('TEST_5_PLAYERS');
    var allRows = t5.getDataRange().getValues();
    var playerRows = allRows.slice(1).filter(function (r) {
      return String(r[0]) === classInstanceId;
    });

    if (playerRows.length !== 5) {
      throw new Error('processClassEnd_: expected 5 players for ' +
        classInstanceId + ', found ' + playerRows.length);
    }

    var first = playerRows[0];

    // Check class is not cancelled
    var classRow = getClassScheduleRow_(workbook, safeStr_(first[1]));
    if (!classRow) {
      throw new Error('processClassEnd_: class not found in CLASS_SCHEDULE: ' + first[1]);
    }
    var rowStatus = String(first[16] || 'Scheduled').toLowerCase();
    var schedStatus = String(classRow[14] || '').toLowerCase();
    if (rowStatus === 'cancelled' || rowStatus === 'canceled' ||
        schedStatus === 'cancelled' || schedStatus === 'canceled') {
      log_(classInstanceId, '', 'CLASS_END_TRIGGER', 'SKIPPED_CANCELLED',
        'Class is cancelled; email not sent.', '', '');
      return;
    }

    // Duplicate prevention
    var emailStatuses = playerRows.map(function (r) {
      return String(r[12] || 'Pending').toUpperCase();
    });
    if (emailStatuses.every(function (s) { return s === 'SENT'; })) {
      log_(classInstanceId, '', 'CLASS_END_TRIGGER', 'SKIPPED_DUPLICATE',
        'Email already sent for this class instance.', first[7], '');
      return;
    }
    if (emailStatuses.some(function (s) { return s === 'SENDING' || s === 'SENT'; })) {
      logAndAlert_(classInstanceId, '', 'CLASS_END_TRIGGER', 'REQUIRES_ADMIN_REVIEW',
        'Partial or indeterminate email status. Resend blocked.', first[7], '');
      return;
    }

    // Time gate (bypassed when simulateEnd = true)
    if (!simulateEnd) {
      var classEndDt = parseClassDateTime_(formatSheetDate_(first[2]), formatSheetTime_(first[4]));
      if (new Date().getTime() < classEndDt.getTime()) { return; }
    }

    // Build email
    var formId = PropertiesService.getScriptProperties().getProperty(CONFIG.formProperty);
    var recipient = String(first[7] || '');
    if (!isValidEmail_(recipient)) {
      throw new Error('processClassEnd_: invalid or missing coach email: ' + recipient);
    }

    var classDate = formatSheetDate_(first[2]);
    var classStart = formatSheetTime_(first[3]);
    var classEnd = formatSheetTime_(first[4]);
    var coachName = String(first[6] || 'Coach');
    var teamName = String(classRow[9] || CONFIG.teamName);
    var className = String(classRow[1] || CONFIG.classId);

    var linkLines = playerRows.map(function (r, idx) {
      if (!r[11]) {
        throw new Error('processClassEnd_: missing prefilled link for ' + r[9]);
      }
      return 'Player ' + (idx + 1) + ' – ' + String(r[10]) + '\n' + String(r[11]);
    });

    var subject = 'Golden Boots | Post-class assessment required | ' +
      classDate + ' | ' + teamName;

    var body = [
      'Hello ' + coachName + ',',
      '',
      'The scheduled class has ended. Please complete the assessment form for each player below.',
      '',
      'Class: ' + className,
      'Date: ' + classDate,
      'Time: ' + classStart + '–' + classEnd + ' (' + CONFIG.timezone + ')',
      'Team: ' + teamName,
      '',
    ].concat(linkLines).concat([
      '',
      'Please submit one form per player. Class and player details are already prefilled.',
      'Complete only the assessment fields relevant to this session.',
      'Fitness and sprint test fields should be filled only when scheduled.',
      '',
      'Thank you,',
      'Golden Boots Academy',
    ]).join('\n');

    // Mark SENDING before attempting delivery
    playerRows.forEach(function (_, idx) {
      t5.getRange(idx + 2, 13).setValue('SENDING');
    });
    log_(classInstanceId, '', 'COACH_EMAIL', 'SENDING',
      'Sending one email with 5 prefilled form links.', recipient, '');

    // Send email
    try {
      MailApp.sendEmail({ to: recipient, subject: subject, body: body });
    } catch (err) {
      playerRows.forEach(function (_, idx) {
        t5.getRange(idx + 2, 13).setValue('Failed');
      });
      logAndAlert_(classInstanceId, '', 'COACH_EMAIL', 'FAILED', err, recipient, '');
      throw err;
    }

    // Mark SENT
    playerRows.forEach(function (r, idx) {
      t5.getRange(idx + 2, 13).setValue('Sent');
      t5.getRange(idx + 2, 17).setValue('Completed');
      updateTrackerEmailStatus_(workbook, classInstanceId, String(r[9]), 'Sent');
      log_(classInstanceId, String(r[9]), 'COACH_EMAIL_LINK',
        'SENT', 'Included in class email.', recipient, String(r[11]));
    });

    // Mark CLASS_SCHEDULE row as Completed
    var csSheet = workbook.getSheetByName('CLASS_SCHEDULE');
    var csRows = csSheet.getDataRange().getValues();
    var csIdx = csRows.findIndex(function (r, i) {
      return i > 0 && String(r[0]) === String(first[1]);
    });
    if (csIdx > 0) {
      csSheet.getRange(csIdx + 1, 15).setValue('Completed');
    }

    log_(classInstanceId, '', 'COACH_EMAIL', 'SENT',
      'Email sent with 5 prefilled links.', recipient,
      'https://docs.google.com/forms/d/' + formId);

  } catch (err) {
    logAndAlert_(classInstanceId, '', 'CLASS_END_TRIGGER', 'FAILED', err, '', '');
    throw err;
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// COACH SUBMISSION HANDLER (Requirements 6–9)
// ---------------------------------------------------------------------------

function handleSubmission_(formResponse) {
  var workbook = getWorkbook_();
  var values = {};
  formResponse.getItemResponses().forEach(function (ir) {
    var val = ir.getResponse();
    values[ir.getItem().getTitle()] = Array.isArray(val)
      ? val.join(', ')
      : String(val == null ? '' : val).trim();
  });

  var classInstanceId = values[F.CLASS_INSTANCE_ID] || '';
  var playerId = values[F.PLAYER_ID] || '';

  // Validate the submission maps to a known pilot player
  var pilotRow = findPilotRow_(workbook, classInstanceId, playerId);
  if (!pilotRow) {
    throw new Error('handleSubmission_: no matching pilot row for ' +
      classInstanceId + ' / ' + playerId);
  }

  // Duplicate prevention
  var tracker = getTrackerRow_(workbook, classInstanceId, playerId);
  if (!tracker) {
    throw new Error('handleSubmission_: FORM_TRACKER row missing for ' + playerId);
  }
  if (String(tracker[6]).toUpperCase() === 'SUBMITTED') {
    log_(classInstanceId, playerId, 'FORM_SUBMISSION', 'SKIPPED_DUPLICATE',
      'Response already processed for this player and class.', '', '');
    return;
  }

  validateSubmission_(values, pilotRow);

  var submittedAt = formResponse.getTimestamp();
  var assessDate = Utilities.formatDate(submittedAt, CONFIG.timezone, 'yyyy-MM-dd');
  var responseId = formResponse.getId();

  // Build session notes
  var notes = [
    values[F.STRENGTHS]    ? 'Strengths: ' + values[F.STRENGTHS]        : '',
    values[F.IMPROVEMENTS] ? 'To improve: ' + values[F.IMPROVEMENTS]    : '',
    values[F.COMMENTS]     ? 'Comments: ' + values[F.COMMENTS]           : '',
  ].filter(Boolean).join(' | ');

  // — Requirement 6a: Attendance —
  appendOnce_(workbook.getSheetByName('ATTENDANCE'),
    'ATT-' + classInstanceId + '-' + playerId, [
      'ATT-' + classInstanceId + '-' + playerId,
      classInstanceId, 'Scheduled', values[F.CLASS_ID], assessDate,
      values[F.COACH_ID], values[F.TEAM_ID],
      playerId, values[F.PLAYER_NAME],
      values[F.ATTENDANCE], 'Completed', notes,
      submittedAt.toISOString(),
    ]);

  // — Requirement 6b: Technical Assessment —
  var techId = 'TECH-' + classInstanceId + '-' + playerId;
  appendOnce_(workbook.getSheetByName('TECHNICAL_ASSESSMENT'), techId, [
    techId, classInstanceId, assessDate,
    playerId, values[F.PLAYER_NAME],
    values[F.PASSING] || '',
    '',                              // First_Touch (not in form)
    values[F.BALL_CONTROL] || '',
    values[F.DRIBBLING] || '',
    values[F.SHOOTING] || '',
    '',                              // Tackling (not in form)
    '',                              // Other_Skill
    '1–5 coach-observed scale',
    values[F.COACH_ID], notes,
  ]);

  // — Requirements 6c / 7: Physical Assessment —
  var fitnessSummary = recordFitness_(workbook, values, playerId, assessDate);
  var sprintSummary = recordSprint_(workbook, values, playerId, assessDate);

  // — Requirement 8: Performance Agent —
  var reportResult = runPerformanceAgent_(
    workbook, values, playerId, classInstanceId, assessDate, fitnessSummary, sprintSummary
  );

  // — Requirement 9: Update FORM_TRACKER + TEST_5_PLAYERS —
  var trackerSheet = workbook.getSheetByName('FORM_TRACKER');
  var trackerRowNum = Number(tracker[8]);
  trackerSheet.getRange(trackerRowNum, 4).setValue(responseId || '');
  trackerSheet.getRange(trackerRowNum, 7).setValue('Submitted');
  trackerSheet.getRange(trackerRowNum, 8).setValue(new Date());
  findT5Cell_(workbook, classInstanceId, playerId, 14).setValue('Submitted');

  log_(classInstanceId, playerId, 'FORM_SUBMISSION', 'SUCCESS',
    'Assessment stored. Report: ' + reportResult.reportId, '', '');

  // — Requirement: POST to Node backend dashboard (optional — set BACKEND_WEBHOOK_URL) —
  postToBackend_(classInstanceId, values, fitnessSummary, sprintSummary, submittedAt);
}

// ---------------------------------------------------------------------------
// BACKEND WEBHOOK  (fires after every successful submission)
// ---------------------------------------------------------------------------

/**
 * POST the processed submission to the Node backend so the React dashboard
 * updates in real-time.  Silently skips when BACKEND_WEBHOOK_URL is not set.
 *
 * To activate:
 *   PropertiesService.getScriptProperties()
 *     .setProperty('BACKEND_WEBHOOK_URL', 'http://your-server:3001/api/coach-assessment/submission');
 * or add it via Script Properties in Apps Script Project Settings.
 */
function postToBackend_(classInstanceId, values, fitnessSummary, sprintSummary, submittedAt) {
  var props = PropertiesService.getScriptProperties();
  var webhookUrl = props.getProperty('BACKEND_WEBHOOK_URL');
  if (!webhookUrl) return;  // Not configured – skip silently

  var techVals = [F.PASSING, F.DRIBBLING, F.SHOOTING, F.BALL_CONTROL]
    .map(function (f) { return parseInt(values[f] || '', 10); })
    .filter(function (n) { return !isNaN(n) && n >= 1 && n <= 5; });
  var techAvg = techVals.length
    ? Math.round((techVals.reduce(function (a, b) { return a + b; }, 0) / techVals.length) * 100) / 100
    : null;

  var payload = {
    class_instance_id: classInstanceId,
    class_id: values[F.CLASS_ID] || CONFIG.classId,
    class_date: values[F.CLASS_DATE] || CONFIG.classDate,
    coach_id: values[F.COACH_ID] || CONFIG.coachId,
    coach_name: values[F.COACH_NAME] || CONFIG.coachName,
    team_id: values[F.TEAM_ID] || CONFIG.teamId,
    player_id: values[F.PLAYER_ID],
    player_name: values[F.PLAYER_NAME],
    attendance_status: values[F.ATTENDANCE],
    effort: values[F.EFFORT] || null,
    discipline_focus: values[F.DISCIPLINE] || null,
    passing: values[F.PASSING] || null,
    dribbling: values[F.DRIBBLING] || null,
    shooting: values[F.SHOOTING] || null,
    ball_control: values[F.BALL_CONTROL] || null,
    strengths_observed: values[F.STRENGTHS] || null,
    areas_to_improve: values[F.IMPROVEMENTS] || null,
    coach_comments: values[F.COMMENTS] || null,
    fitness_test_due: values[F.FITNESS_DUE] || 'No',
    fitness_test_name: values[F.FITNESS_NAME] || null,
    fitness_result: fitnessSummary !== 'Not scheduled' ? fitnessSummary : null,
    sprint_test_due: values[F.SPRINT_DUE] || 'No',
    sprint_distance_m: values[F.SPRINT_DISTANCE] || null,
    sprint_time_seconds: values[F.SPRINT_TIME] || null,
    submitted_at: submittedAt ? submittedAt.toISOString() : new Date().toISOString(),
    technical_average: techAvg,
  };

  try {
    var response = UrlFetchApp.fetch(webhookUrl, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
      followRedirects: true,
    });
    var code = response.getResponseCode();
    if (code !== 200 && code !== 201) {
      Logger.log('postToBackend_: HTTP ' + code + ' – ' + response.getContentText().slice(0, 200));
    } else {
      Logger.log('postToBackend_: OK (' + code + ') player=' + values[F.PLAYER_ID]);
    }
  } catch (err) {
    Logger.log('postToBackend_: failed – ' + String(err));
    // Non-fatal – workbook already updated, do not rethrow
  }
}

// ---------------------------------------------------------------------------
// SUBMISSION VALIDATION
// ---------------------------------------------------------------------------

function validateSubmission_(values, pilotRow) {
  // System fields must match pilot fixture
  var checks = [
    [F.CLASS_ID, 1],
    [F.CLASS_INSTANCE_ID, 0],
    [F.COACH_ID, 5],
    [F.TEAM_ID, 8],
    [F.PLAYER_ID, 9],
    [F.PLAYER_NAME, 10],
  ];
  checks.forEach(function (pair) {
    if (String(values[pair[0]] || '') !== String(pilotRow[pair[1]] || '')) {
      throw new Error('validateSubmission_: system field mismatch – ' + pair[0] +
        ' (got "' + values[pair[0]] + '", expected "' + pilotRow[pair[1]] + '")');
    }
  });
  if (!values[F.ATTENDANCE]) {
    throw new Error('validateSubmission_: Attendance_Status is required.');
  }
  if (!values[F.EFFORT]) {
    throw new Error('validateSubmission_: Effort is required.');
  }
  if (String(values[F.FITNESS_DUE]).toLowerCase() === 'yes') {
    if (!values[F.FITNESS_NAME] || !values[F.FITNESS_RESULT]) {
      throw new Error('validateSubmission_: Fitness_Test_Name and Fitness_Result ' +
        'are required when Fitness_Test_Due = Yes.');
    }
  }
  if (String(values[F.SPRINT_DUE]).toLowerCase() === 'yes') {
    if (!values[F.SPRINT_DISTANCE] || !values[F.SPRINT_TIME]) {
      throw new Error('validateSubmission_: Sprint_Distance_m and Sprint_Time_seconds ' +
        'are required when Sprint_Test_Due = Yes.');
    }
  }
  if (!values[F.CONFIRMATION]) {
    throw new Error('validateSubmission_: Coach_Submission_Confirmation is required.');
  }
  [F.EFFORT, F.DISCIPLINE, F.PASSING, F.DRIBBLING, F.SHOOTING, F.BALL_CONTROL]
    .forEach(function (field) {
      var v = values[field];
      if (v && !/^[1-5]$/.test(v)) {
        throw new Error('validateSubmission_: ' + field + ' must be 1–5, got "' + v + '"');
      }
    });
}

// ---------------------------------------------------------------------------
// REQUIREMENT 7: PHYSICAL ASSESSMENT
// ---------------------------------------------------------------------------

function recordFitness_(workbook, values, playerId, assessDate) {
  if (String(values[F.FITNESS_DUE]).toLowerCase() !== 'yes') {
    return 'Not scheduled';
  }
  var testName = values[F.FITNESS_NAME];
  var testResult = values[F.FITNESS_RESULT];
  var id = 'FIT-' + values[F.CLASS_INSTANCE_ID] + '-' + playerId;
  var summary = testName + ': ' + testResult;

  // PHYSICAL_ASSESSMENT_RESULTS
  appendOnce_(workbook.getSheetByName('PHYSICAL_ASSESSMENT_RESULTS'), id, [
    id, values[F.CLASS_INSTANCE_ID], assessDate,
    playerId, values[F.PLAYER_NAME],
    testName, testResult, values[F.COACH_ID],
    'Coach-entered. Ensure consistent protocol and unit across tests.',
  ]);

  // FITNESS_ASSESSMENT (map to endurance / agility / power columns)
  var cat = testName.toLowerCase();
  var faRow = [
    id, values[F.CLASS_INSTANCE_ID], assessDate,
    playerId, values[F.PLAYER_NAME],
    '', '', '', '', '', '', '', '', '',
    values[F.COACH_ID], summary,
  ];
  if (/endurance|beep|yo-?yo|cooper/.test(cat)) {
    faRow[5] = testName; faRow[6] = testResult;
  } else if (/agility|illinois/.test(cat)) {
    faRow[7] = testName; faRow[8] = testResult;
  } else if (/power|jump|explosive|broad/.test(cat)) {
    faRow[9] = testName; faRow[10] = testResult;
  }
  appendOnce_(workbook.getSheetByName('FITNESS_ASSESSMENT'), id, faRow);
  return summary;
}

function recordSprint_(workbook, values, playerId, assessDate) {
  if (String(values[F.SPRINT_DUE]).toLowerCase() !== 'yes') {
    return 'Not scheduled';
  }
  var dist = Number(values[F.SPRINT_DISTANCE]);
  var time = Number(values[F.SPRINT_TIME]);
  if (!Number.isFinite(dist) || dist <= 0) {
    throw new Error('recordSprint_: Sprint_Distance_m must be a positive number.');
  }
  if (!Number.isFinite(time) || time <= 0) {
    throw new Error('recordSprint_: Sprint_Time_seconds must be a positive number.');
  }
  var id = 'SPR-' + values[F.CLASS_INSTANCE_ID] + '-' + playerId;
  appendOnce_(workbook.getSheetByName('SPRINT_ASSESSMENT'), id, [
    id, values[F.CLASS_INSTANCE_ID], assessDate,
    playerId, values[F.PLAYER_NAME],
    dist === 10 ? time : '',
    dist === 20 ? time : '',
    '', '',
    values[F.COACH_ID],
    dist + ' m sprint: ' + time + ' s',
  ]);
  return dist + ' m sprint: ' + time + ' s';
}

// ---------------------------------------------------------------------------
// REQUIREMENT 8: PERFORMANCE AGENT
// ---------------------------------------------------------------------------

function runPerformanceAgent_(workbook, values, playerId, classInstanceId,
                               assessDate, fitnessSummary, sprintSummary) {
  var techFields = [
    ['Passing', F.PASSING],
    ['Dribbling', F.DRIBBLING],
    ['Shooting', F.SHOOTING],
    ['Ball Control', F.BALL_CONTROL],
  ];
  var rated = techFields.filter(function (p) {
    return /^[1-5]$/.test(values[p[1]] || '');
  });
  var techAvg = rated.length
    ? Math.round(rated.reduce(function (s, p) {
        return s + Number(values[p[1]]);
      }, 0) / rated.length * 100) / 100
    : null;
  var techSummary = rated.length
    ? rated.map(function (p) { return p[0] + ' ' + values[p[1]] + '/5'; }).join('; ')
    : 'No technical ratings recorded';

  var insights = [
    'Effort: ' + values[F.EFFORT] + '/5.',
    techAvg !== null
      ? 'Technical average (' + rated.length + ' skills): ' + techAvg + '/5.'
      : 'No technical skill ratings recorded.',
    values[F.STRENGTHS]    ? 'Strength observed: ' + values[F.STRENGTHS]        : '',
    values[F.IMPROVEMENTS] ? 'Development area: ' + values[F.IMPROVEMENTS]      : '',
    'Single-session result – no trend inferred.',
  ].filter(Boolean).join(' ');

  var reportId = 'RPT-' + classInstanceId + '-' + playerId;
  appendOnce_(workbook.getSheetByName('PERFORMANCE_REPORTS'), reportId, [
    reportId, playerId, values[F.PLAYER_NAME],
    assessDate, assessDate,
    fitnessSummary, sprintSummary, techSummary,
    'Not assessed in this form', 'Not assessed',
    insights, 'COACH_REVIEW', 'No', 'Yes',
  ]);

  // Upsert PLAYER_PERFORMANCE (latest record per player)
  var ppSheet = workbook.getSheetByName('PLAYER_PERFORMANCE');
  var ppRows = ppSheet.getDataRange().getValues();
  var ppRecord = [
    playerId, values[F.PLAYER_NAME], classInstanceId, assessDate,
    values[F.ATTENDANCE], values[F.EFFORT],
    techAvg !== null ? techAvg : '',
    fitnessSummary, sprintSummary, insights, reportId, new Date(),
  ];
  var existIdx = ppRows.findIndex(function (r, i) {
    return i > 0 && String(r[0]) === playerId;
  });
  if (existIdx < 0) {
    ppSheet.appendRow(ppRecord);
  } else {
    ppSheet.getRange(existIdx + 1, 1, 1, ppRecord.length).setValues([ppRecord]);
  }
  return { reportId: reportId, techAvg: techAvg };
}

// ---------------------------------------------------------------------------
// HELPERS – SHEET OPERATIONS
// ---------------------------------------------------------------------------

function appendOnce_(sheet, id, rowValues) {
  var existing = sheet.getDataRange().getDisplayValues();
  if (existing.slice(1).some(function (r) { return r[0] === id; })) {
    return false;
  }
  sheet.appendRow(rowValues);
  return true;
}

function findPilotRow_(workbook, classInstanceId, playerId) {
  var rows = workbook.getSheetByName('TEST_5_PLAYERS')
    .getDataRange().getValues();
  return rows.slice(1).find(function (r) {
    return String(r[0]) === classInstanceId && String(r[9]) === playerId;
  }) || null;
}

function findT5Cell_(workbook, classInstanceId, playerId, col) {
  var sheet = workbook.getSheetByName('TEST_5_PLAYERS');
  var rows = sheet.getDataRange().getValues();
  var idx = rows.findIndex(function (r, i) {
    return i > 0 && String(r[0]) === classInstanceId && String(r[9]) === playerId;
  });
  if (idx < 1) {
    throw new Error('findT5Cell_: pilot row not found for ' + playerId);
  }
  return sheet.getRange(idx + 1, col);
}

function getTrackerRow_(workbook, classInstanceId, playerId) {
  var sheet = workbook.getSheetByName('FORM_TRACKER');
  var rows = sheet.getDataRange().getValues();
  var idx = rows.findIndex(function (r, i) {
    return i > 0 && String(r[0]) === classInstanceId && String(r[1]) === playerId;
  });
  return idx < 1 ? null : rows[idx].concat(idx + 1);
}

function upsertFormTracker_(workbook, classInstanceId, playerId, formId, link) {
  var sheet = workbook.getSheetByName('FORM_TRACKER');
  var rows = sheet.getDataRange().getValues();
  var idx = rows.findIndex(function (r, i) {
    return i > 0 && String(r[0]) === classInstanceId && String(r[1]) === playerId;
  });
  var record = [classInstanceId, playerId, formId, '', link, 'Pending', 'Pending', new Date()];
  if (idx < 1) {
    sheet.appendRow(record);
  } else {
    sheet.getRange(idx + 1, 1, 1, record.length).setValues([record]);
  }
}

function updateTrackerEmailStatus_(workbook, classInstanceId, playerId, status) {
  var sheet = workbook.getSheetByName('FORM_TRACKER');
  var rows = sheet.getDataRange().getValues();
  var idx = rows.findIndex(function (r, i) {
    return i > 0 && String(r[0]) === classInstanceId && String(r[1]) === playerId;
  });
  if (idx < 1) {
    throw new Error('updateTrackerEmailStatus_: FORM_TRACKER row missing for ' + playerId);
  }
  sheet.getRange(idx + 1, 6).setValue(status);
  sheet.getRange(idx + 1, 8).setValue(new Date());
}

function getClassScheduleRow_(workbook, classId) {
  var rows = workbook.getSheetByName('CLASS_SCHEDULE')
    .getDataRange().getValues();
  return rows.slice(1).find(function (r) {
    return String(r[0]) === classId;
  }) || null;
}

function getWorkbook_() {
  var id = PropertiesService.getScriptProperties().getProperty(CONFIG.workbookProperty);
  if (!id) {
    throw new Error('getWorkbook_: run setupPilot() first.');
  }
  return SpreadsheetApp.openById(id);
}

// ---------------------------------------------------------------------------
// HELPERS – DATE / TIME
// ---------------------------------------------------------------------------

/**
 * Normalises a value that may be a Sheets Date object or a string to YYYY-MM-DD.
 */
function formatSheetDate_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, CONFIG.timezone, 'yyyy-MM-dd');
  }
  var s = String(val).trim();
  // If it already matches YYYY-MM-DD return it
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) { return s; }
  // Try parsing as a date string
  var d = new Date(s);
  if (!isNaN(d.getTime())) {
    return Utilities.formatDate(d, CONFIG.timezone, 'yyyy-MM-dd');
  }
  return s; // fall back to original – parseClassDateTime_ will throw if wrong
}

/**
 * Normalises a value that may be a Sheets Date object (time-of-day) or a string to HH:MM.
 */
function formatSheetTime_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, CONFIG.timezone, 'HH:mm');
  }
  var s = String(val).trim();
  if (/^\d{1,2}:\d{2}$/.test(s)) {
    return ('0' + s).slice(-5); // ensure HH:MM
  }
  return s;
}

/**
 * Parses a YYYY-MM-DD date and HH:MM time (both plain strings) into a Date in CONFIG.timezone.
 */
function parseClassDateTime_(dateStr, timeStr) {
  var d = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  var t = timeStr.match(/^(\d{2}):(\d{2})$/);
  if (!d || !t) {
    throw new Error('parseClassDateTime_: invalid date "' + dateStr +
      '" or time "' + timeStr + '". Expected YYYY-MM-DD and HH:MM.');
  }
  var iso = d[1] + '-' + d[2] + '-' + d[3] + 'T' + t[1] + ':' + t[2] + ':00';
  return new Date(Utilities.parseDate(iso, CONFIG.timezone, "yyyy-MM-dd'T'HH:mm:ss"));
}

function safeStr_(val) {
  if (val instanceof Date) {
    // Should not normally be called on a date cell, but be safe
    return Utilities.formatDate(val, CONFIG.timezone, 'yyyy-MM-dd');
  }
  return String(val == null ? '' : val).trim();
}

// ---------------------------------------------------------------------------
// HELPERS – LOGGING & ALERTS (Requirement 10)
// ---------------------------------------------------------------------------

function log_(classInstanceId, playerId, event, status, details, emailTo, formLink) {
  var workbook = getWorkbook_();
  workbook.getSheetByName('AUTOMATION_LOG').appendRow([
    'LOG-' + Utilities.getUuid(),
    new Date(),
    classInstanceId,
    playerId,
    event,
    status,
    String(details || '').slice(0, 500),
    emailTo || '',
    formLink || '',
  ]);
}

function logAndAlert_(classInstanceId, playerId, event, status, err, emailTo, formLink) {
  var message = (err instanceof Error) ? err.message : String(err);
  log_(classInstanceId, playerId, event, status, message, emailTo, formLink);
  var adminEmail = PropertiesService.getScriptProperties()
    .getProperty(CONFIG.adminEmailProperty);
  if (isValidEmail_(adminEmail)) {
    MailApp.sendEmail({
      to: adminEmail,
      subject: 'Golden Boots ALERT: ' + event + ' (' + status + ')',
      body: [
        'Event: ' + event,
        'Status: ' + status,
        'Class instance: ' + classInstanceId,
        'Player: ' + (playerId || 'N/A'),
        'Details: ' + message,
      ].join('\n'),
    });
  }
}

// ---------------------------------------------------------------------------
// HELPERS – MISC
// ---------------------------------------------------------------------------

function isValidEmail_(val) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(val || '').trim());
}

function writeInfoTab_(workbook, form, adminEmail) {
  var sheet = workbook.getSheetByName('START_HERE');
  var info = [
    ['Purpose', 'Golden Boots initial 5-player coach assessment pilot (synthetic data only).'],
    ['Timezone', CONFIG.timezone],
    ['Pilot class', CONFIG.classInstanceId + ' | ' + CONFIG.classId +
      ' | ' + CONFIG.classDate + ' | ' + CONFIG.classStartTime + '–' + CONFIG.classEndTime],
    ['Scheduler', 'Checks every ' + CONFIG.pollMinutes + ' min; fires once class end time passes.'],
    ['Admin email', adminEmail],
    ['Workbook URL', workbook.getUrl()],
    ['Form URL', form.getPublishedUrl()],
    ['Form editor', form.getEditUrl()],
  ];
  if (sheet.getLastRow() === 1) {
    sheet.getRange(2, 1, info.length, 2).setValues(info);
  } else {
    // Overwrite info rows (rows 2–9) without touching any other data
    sheet.getRange(2, 1, info.length, 2).setValues(info);
  }
}
