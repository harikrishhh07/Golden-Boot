const CONFIG = {
  timezone: 'Asia/Dubai',
  classInstanceId: 'GB-TEST-001',
  spreadsheetProperty: 'PILOT_SPREADSHEET_ID',
  formProperty: 'PILOT_FORM_ID',
  adminEmailProperty: 'PILOT_ADMIN_EMAIL',
  fitnessTestDue: 'Yes',
  sprintTestDue: 'No',
  pollMinutes: 5,
};

const HEADERS = {
  START_HERE: ['Item', 'Details'],
  TEST_5_PLAYERS: [
    'Class_Instance_ID', 'Class_ID', 'Class_Date', 'Start_Time', 'End_Time',
    'Coach_ID', 'Coach_Name', 'Coach_Email', 'Team_ID', 'Player_ID',
    'Player_Name', 'Prefilled_Form_Link', 'Email_Status', 'Submission_Status',
    'Fitness_Test_Due', 'Sprint_Test_Due', 'Class_Status',
  ],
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
  AUTOMATION_LOG: [
    'Log_ID', 'Timestamp', 'Class_Instance_ID', 'Player_ID', 'Event', 'Status',
    'Details / Error', 'Email_To', 'Form_Link',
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
  PHYSICAL_ASSESSMENT_RESULTS: [
    'Assessment_ID', 'Class_Instance_ID', 'Assessment_Date', 'Player_ID',
    'Player_Name', 'Test_Name', 'Result_and_Unit', 'Coach_ID', 'Notes',
  ],
};

const TEST_PLAYERS = [
  ['PLAYER-001', 'Test Player 1'],
  ['PLAYER-002', 'Test Player 2'],
  ['PLAYER-003', 'Test Player 3'],
  ['PLAYER-004', 'Test Player 4'],
  ['PLAYER-005', 'Test Player 5'],
];

const FORM_FIELDS = {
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

function setupPilot() {
  const properties = PropertiesService.getScriptProperties();
  const adminEmail = Session.getEffectiveUser().getEmail();
  if (!adminEmail) {
    throw new Error('Google did not provide the signed-in account email. Pilot setup stopped.');
  }
  properties.setProperty(CONFIG.adminEmailProperty, adminEmail);

  let spreadsheet;
  const spreadsheetId = properties.getProperty(CONFIG.spreadsheetProperty);
  if (spreadsheetId) {
    spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  } else {
    spreadsheet = SpreadsheetApp.create('Golden Boots - Coach Assessment Pilot');
    properties.setProperty(CONFIG.spreadsheetProperty, spreadsheet.getId());
  }

  initializeWorkbook_(spreadsheet, adminEmail);

  let form;
  const formId = properties.getProperty(CONFIG.formProperty);
  if (formId) {
    form = FormApp.openById(formId);
  } else {
    form = FormApp.create('Golden Boots – Post-Class Player Assessment');
    buildMasterForm_(form);
    properties.setProperty(CONFIG.formProperty, form.getId());
  }
  form.setDestination(FormApp.DestinationType.SPREADSHEET, spreadsheet.getId());
  form.setAcceptingResponses(true);
  form.setCollectEmail(false);
  form.setAllowResponseEdits(false);

  preparePilotRows_(spreadsheet, form, adminEmail);
  installTriggers_(form);
  writeSetupLinks_(spreadsheet, form);
  Logger.log('Pilot workbook: ' + spreadsheet.getUrl());
  Logger.log('Master assessment form: ' + form.getPublishedUrl());
}

function runPilotNow() {
  processClassInstance_(CONFIG.classInstanceId, true);
}

function checkDueClasses() {
  processClassInstance_(CONFIG.classInstanceId, false);
}

function onAssessmentSubmit(event) {
  if (!event || !event.response) {
    throw new Error('Form submission event is missing its response.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    processAssessmentResponse_(event.response);
  } catch (error) {
    logAndAlert_(
      CONFIG.classInstanceId,
      '',
      'FORM_SUBMISSION',
      'FAILED',
      error,
      '',
      '',
    );
    throw error;
  } finally {
    lock.releaseLock();
  }
}

function initializeWorkbook_(spreadsheet, adminEmail) {
  Object.keys(HEADERS).forEach(function (name) {
    let sheet = spreadsheet.getSheetByName(name);
    if (!sheet) {
      if (name === 'START_HERE' && spreadsheet.getSheets().length === 1) {
        sheet = spreadsheet.getSheets()[0];
        sheet.setName(name);
      } else {
        sheet = spreadsheet.insertSheet(name);
      }
    }

    const header = HEADERS[name];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, header.length).setValues([header]);
      sheet.setFrozenRows(1);
    } else {
      const current = sheet.getRange(1, 1, 1, header.length).getDisplayValues()[0];
      if (current.join('|') !== header.join('|')) {
        throw new Error('Unexpected header row in ' + name + '. No data was overwritten.');
      }
    }
  });

  const start = spreadsheet.getSheetByName('START_HERE');
  if (start.getLastRow() === 1) {
    start.getRange(2, 1, 5, 2).setValues([
      ['Purpose', 'Initial five-player coach assessment pilot; synthetic records only.'],
      ['Timezone', CONFIG.timezone],
      ['Schedule', 'Every five minutes; only after scheduled end time and if not cancelled.'],
      ['Pilot class', CONFIG.classInstanceId + ' / GB-CLASS-001 / 2026-12-20 / 16:00–17:00'],
      ['Admin alerts', adminEmail],
    ]);
  }

  seedPilotFixture_(spreadsheet, adminEmail);
}

function seedPilotFixture_(spreadsheet, adminEmail) {
  const classSchedule = spreadsheet.getSheetByName('CLASS_SCHEDULE');
  if (classSchedule.getLastRow() === 1) {
    classSchedule.appendRow([
      'GB-CLASS-001', 'Synthetic Pilot Class', 'SUN', '16:00', '17:00',
      'Pilot field', 'COACH-001', 'Test Coach', 'TEAM-001', 'Pilot Team',
      'Pilot', 'Training', '2026-12-20', '2026-12-20', 'Scheduled',
      'Synthetic test fixture',
    ]);
  }

  const schedule = spreadsheet.getSheetByName('EXTRA_CLASSES');
  if (schedule.getLastRow() === 1) {
    schedule.appendRow([
      'GB-EXTRA-001', 'Synthetic Pilot Class', '2026-12-20', '16:00', '17:00',
      'Pilot field', 'COACH-001', 'Test Coach', 'TEAM-001', 'Pilot Team',
      'Pilot', 'Training', 'Scheduled', 'No', 'Synthetic test fixture',
    ]);
  }

  const roster = spreadsheet.getSheetByName('PLAYER_ROSTER');
  if (roster.getLastRow() === 1) {
    TEST_PLAYERS.forEach(function (player) {
      roster.appendRow([
        player[0], player[1], '', 'Pilot', 'TEAM-001', 'Pilot Team',
        'COACH-001', 'Test Coach', '', '', '', '', 'Email', 'Active',
      ]);
    });
  }

  const tracker = spreadsheet.getSheetByName('TEST_5_PLAYERS');
  if (tracker.getLastRow() === 1) {
    TEST_PLAYERS.forEach(function (player) {
      tracker.appendRow([
        CONFIG.classInstanceId, 'GB-CLASS-001', '2026-12-20', '16:00', '17:00',
        'COACH-001', 'Test Coach', adminEmail, 'TEAM-001', player[0], player[1],
        '', 'Pending', 'Pending', CONFIG.fitnessTestDue, CONFIG.sprintTestDue,
        'Scheduled',
      ]);
    });
  }
}

function buildMasterForm_(form) {
  form
    .setTitle('Golden Boots – Post-Class Player Assessment')
    .setDescription(
      'Complete one submission for the player named in this form. Class and player details are prefilled. Submit one form per player. System-filled details are validated when submitted.',
    )
    .setConfirmationMessage('Assessment submitted. Thank you.')
    .setShowLinkToRespondAgain(false);

  const items = {};
  addSection_(form, 'SYSTEM DETAILS');
  [
    FORM_FIELDS.CLASS_ID,
    FORM_FIELDS.CLASS_INSTANCE_ID,
    FORM_FIELDS.CLASS_DATE,
    FORM_FIELDS.CLASS_START_TIME,
    FORM_FIELDS.CLASS_END_TIME,
    FORM_FIELDS.COACH_ID,
    FORM_FIELDS.COACH_NAME,
    FORM_FIELDS.TEAM_ID,
    FORM_FIELDS.PLAYER_ID,
    FORM_FIELDS.PLAYER_NAME,
  ].forEach(function (title) {
    items[title] = form.addTextItem()
      .setTitle(title)
      .setRequired(true)
      .setHelpText('System-filled. Do not edit; values are validated on submission.');
  });

  addSection_(form, 'ATTENDANCE');
  items[FORM_FIELDS.ATTENDANCE] = form.addListItem()
    .setTitle(FORM_FIELDS.ATTENDANCE)
    .setChoiceValues(['Present', 'Absent', 'Late', 'Excused'])
    .setRequired(true);

  addSection_(form, 'SESSION ASSESSMENT');
  items[FORM_FIELDS.EFFORT] = addScale_(form, FORM_FIELDS.EFFORT, true, 'Very low', 'Excellent');
  items[FORM_FIELDS.DISCIPLINE] = addScale_(
    form, FORM_FIELDS.DISCIPLINE, false, 'Needs improvement', 'Excellent',
  );

  addSection_(form, 'TECHNICAL SKILLS');
  [FORM_FIELDS.PASSING, FORM_FIELDS.DRIBBLING, FORM_FIELDS.SHOOTING, FORM_FIELDS.BALL_CONTROL]
    .forEach(function (title) {
      items[title] = addScale_(form, title, false, 'Needs improvement', 'Excellent');
    });

  addSection_(form, 'COACH OBSERVATIONS');
  [FORM_FIELDS.STRENGTHS, FORM_FIELDS.IMPROVEMENTS, FORM_FIELDS.COMMENTS]
    .forEach(function (title) {
      items[title] = form.addParagraphTextItem().setTitle(title).setRequired(false);
    });

  addSection_(form, 'PERIODIC FITNESS TEST');
  items[FORM_FIELDS.FITNESS_DUE] = addYesNo_(form, FORM_FIELDS.FITNESS_DUE);
  items[FORM_FIELDS.FITNESS_NAME] = form.addTextItem()
    .setTitle(FORM_FIELDS.FITNESS_NAME)
    .setHelpText('Complete only when Fitness_Test_Due is Yes; include the test protocol.')
    .setRequired(false);
  items[FORM_FIELDS.FITNESS_RESULT] = form.addTextItem()
    .setTitle(FORM_FIELDS.FITNESS_RESULT)
    .setHelpText('Enter the result and unit. Required by the workflow when fitness is due.')
    .setRequired(false);

  addSection_(form, 'PERIODIC SPRINT TEST');
  items[FORM_FIELDS.SPRINT_DUE] = addYesNo_(form, FORM_FIELDS.SPRINT_DUE);
  items[FORM_FIELDS.SPRINT_DISTANCE] = form.addTextItem()
    .setTitle(FORM_FIELDS.SPRINT_DISTANCE)
    .setHelpText('Enter distance in metres only when Sprint_Test_Due is Yes.')
    .setRequired(false);
  items[FORM_FIELDS.SPRINT_TIME] = form.addTextItem()
    .setTitle(FORM_FIELDS.SPRINT_TIME)
    .setHelpText('Enter time in seconds only when Sprint_Test_Due is Yes.')
    .setRequired(false);

  addSection_(form, 'SUBMISSION');
  items[FORM_FIELDS.CONFIRMATION] = form.addCheckboxItem()
    .setTitle(FORM_FIELDS.CONFIRMATION)
    .setChoiceValues(['I confirm this assessment is accurate to the best of my observation.'])
    .setRequired(true);

  PropertiesService.getScriptProperties()
    .setProperty('FORM_ITEM_IDS', JSON.stringify(
      Object.keys(items).reduce(function (result, key) {
        result[key] = items[key].getId();
        return result;
      }, {}),
    ));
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

function addYesNo_(form, title) {
  return form.addListItem()
    .setTitle(title)
    .setChoiceValues(['Yes', 'No'])
    .setRequired(true);
}

function preparePilotRows_(spreadsheet, form, adminEmail) {
  const tracker = spreadsheet.getSheetByName('TEST_5_PLAYERS');
  const itemIds = JSON.parse(
    PropertiesService.getScriptProperties().getProperty('FORM_ITEM_IDS') || '{}',
  );
  const items = form.getItems().reduce(function (result, item) {
    result[item.getId()] = item;
    return result;
  }, {});
  const rows = tracker.getDataRange().getValues();
  if (rows.length !== 6) {
    throw new Error('Pilot setup requires exactly five TEST_5_PLAYERS rows.');
  }

  rows.slice(1).forEach(function (row, index) {
    const playerId = String(row[9] || '');
    const playerName = String(row[10] || '');
    if (!playerId || !playerName) {
      throw new Error('Missing player ID or name on pilot row ' + (index + 2));
    }
    const data = {
      Class_ID: row[1],
      Class_Instance_ID: row[0],
      Class_Date: row[2],
      Class_Start_Time: row[3],
      Class_End_Time: row[4],
      Coach_ID: row[5],
      Coach_Name: row[6],
      Team_ID: row[8],
      Player_ID: playerId,
      Player_Name: playerName,
      Fitness_Test_Due: row[14],
      Sprint_Test_Due: row[15],
    };
    const response = form.createResponse();
    Object.keys(data).forEach(function (title) {
      const id = itemIds[title];
      const item = id ? items[id] : findFormItem_(form, title);
      if (!item) {
        throw new Error('Missing form question: ' + title);
      }
      const value = String(data[title] || '');
      const responseItem = item.getType() === FormApp.ItemType.LIST
        ? item.asListItem().createResponse(value)
        : item.asTextItem().createResponse(value);
      response.withItemResponse(responseItem);
    });

    const link = response.toPrefilledUrl();
    tracker.getRange(index + 2, 8).setValue(adminEmail);
    tracker.getRange(index + 2, 12).setValue(link);
    upsertTracker_(spreadsheet, data.Class_Instance_ID, playerId, form.getId(), link);
  });
}

function findFormItem_(form, title) {
  return form.getItems().filter(function (item) {
    return item.getTitle() === title;
  })[0] || null;
}

function installTriggers_(form) {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (['checkDueClasses', 'onAssessmentSubmit'].indexOf(trigger.getHandlerFunction()) >= 0) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('checkDueClasses').timeBased().everyMinutes(CONFIG.pollMinutes).create();
  ScriptApp.newTrigger('onAssessmentSubmit').forForm(form).onFormSubmit().create();
}

function writeSetupLinks_(spreadsheet, form) {
  const sheet = spreadsheet.getSheetByName('START_HERE');
  const rows = [
    ['Pilot workbook URL', spreadsheet.getUrl()],
    ['Reusable master form URL', form.getPublishedUrl()],
    ['Form editor URL', form.getEditUrl()],
  ];
  sheet.getRange(7, 1, rows.length, 2).setValues(rows);
}

function processClassInstance_(classInstanceId, simulateEnd) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return;
  }
  try {
    const spreadsheet = getPilotSpreadsheet_();
    const sheet = spreadsheet.getSheetByName('TEST_5_PLAYERS');
    const allRows = sheet.getDataRange().getValues();
    const rows = allRows.slice(1).filter(function (row) {
      return String(row[0]) === classInstanceId;
    });

    if (rows.length !== 5) {
      throw new Error('Expected exactly five players for class ' + classInstanceId);
    }
    const first = rows[0];
    const status = String(first[16] || 'Scheduled').toLowerCase();
    const classSchedule = spreadsheet.getSheetByName('CLASS_SCHEDULE')
      .getDataRange().getValues()
      .slice(1)
      .filter(function (row) { return String(row[0]) === String(first[1]); })[0];
    if (!classSchedule) {
      throw new Error('Class is missing from CLASS_SCHEDULE: ' + first[1]);
    }
    const scheduleStatus = String(classSchedule[14] || '').toLowerCase();
    if (status === 'cancelled' || status === 'canceled' ||
        scheduleStatus === 'cancelled' || scheduleStatus === 'canceled') {
      logAndAlert_(classInstanceId, '', 'CLASS_END_TRIGGER', 'SKIPPED_CANCELLED',
        'Class is cancelled; no email was sent.', '', '');
      return;
    }

    const emailStatuses = rows.map(function (row) {
      return String(row[12] || 'Pending').toUpperCase();
    });
    if (emailStatuses.every(function (value) { return value === 'SENT'; })) {
      logEvent_(classInstanceId, '', 'CLASS_END_TRIGGER', 'SKIPPED_DUPLICATE',
        'Assessment email already sent for this class.', first[7], '');
      return;
    }
    if (emailStatuses.some(function (value) { return value === 'SENDING' || value === 'SENT'; })) {
      logAndAlert_(classInstanceId, '', 'CLASS_END_TRIGGER', 'REQUIRES_ADMIN_REVIEW',
        'Email status is partial or indeterminate. Automatic resend blocked.', first[7], '');
      return;
    }

    const classEnd = parseLocalDateTime_(first[2], first[4]);
    if (!simulateEnd && new Date().getTime() < classEnd.getTime()) {
      return;
    }

    const form = FormApp.openById(
      PropertiesService.getScriptProperties().getProperty(CONFIG.formProperty),
    );
    const recipient = String(first[7] || '');
    if (!isValidEmail_(recipient) || recipient.toLowerCase() === 'coach@example.com') {
      throw new Error('A real pilot recipient is required; the template placeholder is not allowed.');
    }
    const links = rows.map(function (row, index) {
      if (!row[11]) {
        throw new Error('Missing prefilled form link for ' + row[9]);
      }
      return 'Player ' + (index + 1) + ' – ' + row[10] + '\n' + row[11];
    });
    const subject = 'Golden Boots | Post-class assessment required | ' + first[2] +
      ' | ' + classSchedule[9];
    const body = [
      'Hello ' + first[6] + ',',
      '',
      'The scheduled class has ended. Please complete the assessment form for each player below.',
      '',
      'Class: ' + classSchedule[1],
      'Date: ' + first[2],
      'Time: ' + first[3] + '–' + first[4] + ' (' + CONFIG.timezone + ')',
      'Team: ' + classSchedule[9],
      '',
    ].concat(links).concat([
      '',
      'Please submit one form for each player. The class and player details are already prefilled. ' +
      'Complete only the assessment fields relevant to this session. Fitness and sprint test fields ' +
      'should be completed only when scheduled.',
      '',
      'Thank you,',
      'Golden Boots Academy',
    ]).join('\n');

    rows.forEach(function (_row, index) {
      sheet.getRange(index + 2, 13).setValue('SENDING');
    });
    logEvent_(classInstanceId, '', 'COACH_ASSESSMENT_EMAIL', 'SENDING',
      'One email with five player-specific form links.', recipient, '');

    try {
      MailApp.sendEmail({ to: recipient, subject: subject, body: body });
    } catch (error) {
      rows.forEach(function (_row, index) {
        sheet.getRange(index + 2, 13).setValue('Failed');
      });
      logAndAlert_(classInstanceId, '', 'COACH_ASSESSMENT_EMAIL', 'FAILED',
        error, recipient, '');
      throw error;
    }

    rows.forEach(function (row, index) {
      sheet.getRange(index + 2, 13).setValue('Sent');
      sheet.getRange(index + 2, 17).setValue('Completed');
      updateTrackerEmailStatus_(spreadsheet, classInstanceId, String(row[9]), 'Sent');
      logEvent_(classInstanceId, String(row[9]), 'COACH_ASSESSMENT_LINK',
        'SENT', 'Included in the single class email.', recipient, String(row[11]));
    });
    const scheduleSheet = spreadsheet.getSheetByName('CLASS_SCHEDULE');
    const scheduleRows = scheduleSheet.getDataRange().getValues();
    const scheduleIndex = scheduleRows.findIndex(function (row, index) {
      return index > 0 && String(row[0]) === String(first[1]);
    });
    if (scheduleIndex > 0) {
      scheduleSheet.getRange(scheduleIndex + 1, 15).setValue('Completed');
    }
    logEvent_(classInstanceId, '', 'COACH_ASSESSMENT_EMAIL', 'SENT',
      'One email sent with five prefilled links.', recipient, form.getPublishedUrl());
  } catch (error) {
    if (String(error).indexOf('placeholder') >= 0) {
      logAndAlert_(classInstanceId, '', 'CLASS_END_TRIGGER', 'FAILED',
        error, '', '');
    } else if (String(error).indexOf('expected exactly five') >= 0) {
      logAndAlert_(classInstanceId, '', 'CLASS_END_TRIGGER', 'FAILED',
        error, '', '');
    }
    throw error;
  } finally {
    lock.releaseLock();
  }
}

function processAssessmentResponse_(formResponse) {
  const spreadsheet = getPilotSpreadsheet_();
  const values = formResponse.getItemResponses().reduce(function (result, itemResponse) {
    const response = itemResponse.getResponse();
    result[itemResponse.getItem().getTitle()] = Array.isArray(response)
      ? response.join(', ')
      : String(response == null ? '' : response).trim();
    return result;
  }, {});

  const classInstanceId = values[FORM_FIELDS.CLASS_INSTANCE_ID] || '';
  const playerId = values[FORM_FIELDS.PLAYER_ID] || '';
  const playerRow = findPilotRow_(spreadsheet, classInstanceId, playerId);
  if (!playerRow) {
    throw new Error('Submission does not match an assigned pilot player and class.');
  }

  const tracker = getTrackerRow_(spreadsheet, classInstanceId, playerId);
  if (!tracker) {
    throw new Error('Submission tracker row is missing for ' + playerId);
  }
  if (String(tracker[6]).toUpperCase() === 'SUBMITTED') {
    logEvent_(classInstanceId, playerId, 'FORM_SUBMISSION', 'SKIPPED_DUPLICATE',
      'A valid response was already processed for this player and class.', '', '');
    return;
  }

  validateSubmission_(values, playerRow);
  const responseId = formResponse.getId();
  const submittedAt = formResponse.getTimestamp();
  const date = Utilities.formatDate(submittedAt, CONFIG.timezone, 'yyyy-MM-dd');
  const notes = [
    values[FORM_FIELDS.STRENGTHS] ? 'Strengths: ' + values[FORM_FIELDS.STRENGTHS] : '',
    values[FORM_FIELDS.IMPROVEMENTS] ? 'Areas to improve: ' + values[FORM_FIELDS.IMPROVEMENTS] : '',
    values[FORM_FIELDS.COMMENTS] ? 'Coach comments: ' + values[FORM_FIELDS.COMMENTS] : '',
  ].filter(Boolean).join(' | ');

  appendOnce_(spreadsheet.getSheetByName('ATTENDANCE'),
    'ATT-' + classInstanceId + '-' + playerId, [
      'ATT-' + classInstanceId + '-' + playerId,
      classInstanceId, 'Extra', values[FORM_FIELDS.CLASS_ID], date,
      values[FORM_FIELDS.COACH_ID], values[FORM_FIELDS.TEAM_ID], playerId,
      values[FORM_FIELDS.PLAYER_NAME], values[FORM_FIELDS.ATTENDANCE],
      'Completed', notes, submittedAt.toISOString(),
    ]);

  const technical = [
    values[FORM_FIELDS.PASSING],
    '', values[FORM_FIELDS.BALL_CONTROL],
    values[FORM_FIELDS.DRIBBLING],
    values[FORM_FIELDS.SHOOTING],
    '', '', '1–5; coach-observed', values[FORM_FIELDS.COACH_ID], notes,
  ];
  const technicalId = 'TECH-' + classInstanceId + '-' + playerId;
  appendOnce_(spreadsheet.getSheetByName('TECHNICAL_ASSESSMENT'), technicalId, [
    technicalId, classInstanceId, date, playerId, values[FORM_FIELDS.PLAYER_NAME],
  ].concat(technical));

  const fitnessSummary = recordFitness_(spreadsheet, values, playerId, date);
  const sprintSummary = recordSprint_(spreadsheet, values, playerId, date);
  const report = runPerformanceAgent_(
    spreadsheet, values, playerId, classInstanceId, date, fitnessSummary, sprintSummary,
  );

  const rowNumber = Number(tracker[8]);
  spreadsheet.getSheetByName('FORM_TRACKER').getRange(rowNumber, 4)
    .setValue(responseId || '');
  spreadsheet.getSheetByName('FORM_TRACKER').getRange(rowNumber, 7).setValue('Submitted');
  spreadsheet.getSheetByName('FORM_TRACKER').getRange(rowNumber, 8).setValue(new Date());
  findPilotSheetRow_(spreadsheet, classInstanceId, playerId, 14).setValue('Submitted');
  logEvent_(classInstanceId, playerId, 'FORM_SUBMISSION', 'SUCCESS',
    'Assessment stored; Performance Agent report ' + report.reportId + ' created.',
    '', '');
}

function validateSubmission_(values, pilotRow) {
  const fields = [
    [FORM_FIELDS.CLASS_ID, 1],
    [FORM_FIELDS.CLASS_INSTANCE_ID, 0],
    [FORM_FIELDS.COACH_ID, 5],
    [FORM_FIELDS.TEAM_ID, 8],
    [FORM_FIELDS.PLAYER_ID, 9],
    [FORM_FIELDS.PLAYER_NAME, 10],
  ];
  fields.forEach(function (pair) {
    if (String(values[pair[0]] || '') !== String(pilotRow[pair[1]] || '')) {
      throw new Error('System field mismatch: ' + pair[0]);
    }
  });
  if (!values[FORM_FIELDS.ATTENDANCE] || !values[FORM_FIELDS.EFFORT]) {
    throw new Error('Attendance and effort are required.');
  }
  if (String(values[FORM_FIELDS.FITNESS_DUE]).toLowerCase() === 'yes' &&
      (!values[FORM_FIELDS.FITNESS_NAME] || !values[FORM_FIELDS.FITNESS_RESULT])) {
    throw new Error('Fitness test name and result are required when fitness testing is due.');
  }
  if (String(values[FORM_FIELDS.SPRINT_DUE]).toLowerCase() === 'yes' &&
      (!values[FORM_FIELDS.SPRINT_DISTANCE] || !values[FORM_FIELDS.SPRINT_TIME])) {
    throw new Error('Sprint distance and time are required when sprint testing is due.');
  }
  if (!values[FORM_FIELDS.CONFIRMATION]) {
    throw new Error('Coach submission confirmation is required.');
  }
  ['Effort', 'Discipline_Focus', 'Passing', 'Dribbling', 'Shooting', 'Ball_Control']
    .forEach(function (field) {
      if (values[field] && (!/^[1-5]$/.test(values[field]))) {
        throw new Error(field + ' must be a rating from 1 to 5.');
      }
    });
}

function recordFitness_(spreadsheet, values, playerId, date) {
  if (String(values[FORM_FIELDS.FITNESS_DUE]).toLowerCase() !== 'yes') {
    return 'Not scheduled';
  }
  const name = values[FORM_FIELDS.FITNESS_NAME];
  const result = values[FORM_FIELDS.FITNESS_RESULT];
  const id = 'FIT-' + values[FORM_FIELDS.CLASS_INSTANCE_ID] + '-' + playerId;
  const note = name + ': ' + result;
  appendOnce_(spreadsheet.getSheetByName('PHYSICAL_ASSESSMENT_RESULTS'), id, [
    id, values[FORM_FIELDS.CLASS_INSTANCE_ID], date, playerId,
    values[FORM_FIELDS.PLAYER_NAME], name, result, values[FORM_FIELDS.COACH_ID],
    'Coach-entered result; protocol/unit should be consistent across tests.',
  ]);
  const category = name.toLowerCase();
  const row = [
    id, values[FORM_FIELDS.CLASS_INSTANCE_ID], date, playerId,
    values[FORM_FIELDS.PLAYER_NAME], '', '', '', '', '', '', '', '', '',
    values[FORM_FIELDS.COACH_ID], note,
  ];
  if (/endurance|beep|yo-?yo/.test(category)) {
    row[5] = name;
    row[6] = result;
  } else if (/agility/.test(category)) {
    row[7] = name;
    row[8] = result;
  } else if (/power|jump|explosive/.test(category)) {
    row[9] = name;
    row[10] = result;
  }
  appendOnce_(spreadsheet.getSheetByName('FITNESS_ASSESSMENT'), id, row);
  return note;
}

function recordSprint_(spreadsheet, values, playerId, date) {
  if (String(values[FORM_FIELDS.SPRINT_DUE]).toLowerCase() !== 'yes') {
    return 'Not scheduled';
  }
  const distance = Number(values[FORM_FIELDS.SPRINT_DISTANCE]);
  const time = Number(values[FORM_FIELDS.SPRINT_TIME]);
  if (!Number.isFinite(distance) || distance <= 0 || !Number.isFinite(time) || time <= 0) {
    throw new Error('Sprint distance and time must be positive numbers.');
  }
  const id = 'SPR-' + values[FORM_FIELDS.CLASS_INSTANCE_ID] + '-' + playerId;
  appendOnce_(spreadsheet.getSheetByName('SPRINT_ASSESSMENT'), id, [
    id, values[FORM_FIELDS.CLASS_INSTANCE_ID], date, playerId,
    values[FORM_FIELDS.PLAYER_NAME], distance === 10 ? time : '',
    distance === 20 ? time : '',
    '', '', values[FORM_FIELDS.COACH_ID],
    'Distance: ' + distance + ' m; time: ' + time + ' seconds',
  ]);
  return distance + ' m sprint: ' + time + ' seconds';
}

function runPerformanceAgent_(
  spreadsheet, values, playerId, classInstanceId, date, fitnessSummary, sprintSummary,
) {
  const ratingFields = [
    ['Effort', FORM_FIELDS.EFFORT],
    ['Discipline focus', FORM_FIELDS.DISCIPLINE],
    ['Passing', FORM_FIELDS.PASSING],
    ['Dribbling', FORM_FIELDS.DRIBBLING],
    ['Shooting', FORM_FIELDS.SHOOTING],
    ['Ball control', FORM_FIELDS.BALL_CONTROL],
  ];
  const ratings = ratingFields.filter(function (pair) {
    return /^[1-5]$/.test(values[pair[1]] || '');
  });
  const technical = ratings.filter(function (pair) {
    return [FORM_FIELDS.PASSING, FORM_FIELDS.DRIBBLING, FORM_FIELDS.SHOOTING,
      FORM_FIELDS.BALL_CONTROL].indexOf(pair[1]) >= 0;
  });
  const average = technical.length
    ? technical.reduce(function (sum, pair) { return sum + Number(values[pair[1]]); }, 0) / technical.length
    : null;
  const technicalSummary = technical.length
    ? technical.map(function (pair) { return pair[0] + ' ' + values[pair[1]] + '/5'; }).join('; ')
    : 'No technical ratings recorded';
  const roundedAverage = average === null ? '' : Math.round(average * 100) / 100;
  const insights = [
    'Coach-observed effort: ' + values[FORM_FIELDS.EFFORT] + '/5.',
    average === null
      ? 'No technical skill ratings were recorded.'
      : 'Mean of ' + technical.length + ' recorded technical ratings: ' + roundedAverage + '/5.',
    values[FORM_FIELDS.STRENGTHS] ? 'Observed strength: ' + values[FORM_FIELDS.STRENGTHS] : '',
    values[FORM_FIELDS.IMPROVEMENTS] ? 'Coach-identified development area: ' + values[FORM_FIELDS.IMPROVEMENTS] : '',
    'No trend is inferred from this single pilot assessment.',
  ].filter(Boolean).join(' ');
  const reportId = 'RPT-' + classInstanceId + '-' + playerId;
  const report = [
    reportId, playerId, values[FORM_FIELDS.PLAYER_NAME], date, date,
    fitnessSummary, sprintSummary, technicalSummary,
    'Not assessed in the master form', 'Not assessed',
    insights, 'COACH_REVIEW', 'No', 'Yes',
  ];
  appendOnce_(spreadsheet.getSheetByName('PERFORMANCE_REPORTS'), reportId, report);

  const playerSheet = spreadsheet.getSheetByName('PLAYER_PERFORMANCE');
  const playerRows = playerSheet.getDataRange().getValues();
  const performance = [
    playerId, values[FORM_FIELDS.PLAYER_NAME], classInstanceId, date,
    values[FORM_FIELDS.ATTENDANCE], values[FORM_FIELDS.EFFORT], roundedAverage,
    fitnessSummary, sprintSummary, insights, reportId, new Date(),
  ];
  const existingIndex = playerRows.findIndex(function (row, index) {
    return index > 0 && String(row[0]) === playerId;
  });
  if (existingIndex < 0) {
    playerSheet.appendRow(performance);
  } else {
    playerSheet.getRange(existingIndex + 1, 1, 1, performance.length).setValues([performance]);
  }
  return { reportId: reportId, technicalAverage: roundedAverage };
}

function appendOnce_(sheet, id, values) {
  const existing = sheet.getDataRange().getDisplayValues();
  if (existing.slice(1).some(function (row) { return row[0] === id; })) {
    return false;
  }
  sheet.appendRow(values);
  return true;
}

function findPilotRow_(spreadsheet, classInstanceId, playerId) {
  const values = spreadsheet.getSheetByName('TEST_5_PLAYERS').getDataRange().getValues();
  return values.slice(1).filter(function (row) {
    return String(row[0]) === classInstanceId && String(row[9]) === playerId;
  })[0] || null;
}

function findPilotSheetRow_(spreadsheet, classInstanceId, playerId, column) {
  const sheet = spreadsheet.getSheetByName('TEST_5_PLAYERS');
  const rows = sheet.getDataRange().getValues();
  const index = rows.findIndex(function (row, i) {
    return i > 0 && String(row[0]) === classInstanceId && String(row[9]) === playerId;
  });
  if (index < 1) {
    throw new Error('Pilot player row was not found.');
  }
  return sheet.getRange(index + 1, column);
}

function getTrackerRow_(spreadsheet, classInstanceId, playerId) {
  const sheet = spreadsheet.getSheetByName('FORM_TRACKER');
  const rows = sheet.getDataRange().getValues();
  const index = rows.findIndex(function (row, i) {
    return i > 0 && String(row[0]) === classInstanceId && String(row[1]) === playerId;
  });
  return index < 1 ? null : rows[index].concat(index + 1);
}

function upsertTracker_(spreadsheet, classInstanceId, playerId, formId, link) {
  const sheet = spreadsheet.getSheetByName('FORM_TRACKER');
  const rows = sheet.getDataRange().getValues();
  const index = rows.findIndex(function (row, i) {
    return i > 0 && String(row[0]) === classInstanceId && String(row[1]) === playerId;
  });
  const values = [
    classInstanceId, playerId, formId, '', link, 'Pending', 'Pending', new Date(),
  ];
  if (index < 1) {
    sheet.appendRow(values);
  } else {
    sheet.getRange(index + 1, 1, 1, values.length).setValues([values]);
  }
}

function updateTrackerEmailStatus_(spreadsheet, classInstanceId, playerId, status) {
  const sheet = spreadsheet.getSheetByName('FORM_TRACKER');
  const rows = sheet.getDataRange().getValues();
  const index = rows.findIndex(function (row, i) {
    return i > 0 && String(row[0]) === classInstanceId && String(row[1]) === playerId;
  });
  if (index < 1) {
    throw new Error('FORM_TRACKER row missing for ' + playerId);
  }
  sheet.getRange(index + 1, 6).setValue(status);
  sheet.getRange(index + 1, 8).setValue(new Date());
}

function isValidEmail_(value) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(value || '').trim());
}

function parseLocalDateTime_(dateValue, timeValue) {
  const date = String(dateValue).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const time = String(timeValue).trim().match(/^(\d{2}):(\d{2})$/);
  if (!date || !time) {
    throw new Error('Class date/time must use YYYY-MM-DD and HH:MM.');
  }
  const timestamp = date[1] + '-' + date[2] + '-' + date[3] + 'T' +
    time[1] + ':' + time[2] + ':00';
  return new Date(Utilities.parseDate(timestamp, CONFIG.timezone, "yyyy-MM-dd'T'HH:mm:ss"));
}

function logEvent_(classInstanceId, playerId, event, status, details, email, link) {
  const spreadsheet = getPilotSpreadsheet_();
  spreadsheet.getSheetByName('AUTOMATION_LOG').appendRow([
    'LOG-' + Utilities.getUuid(), new Date(), classInstanceId, playerId,
    event, status, String(details || '').slice(0, 500), email || '', link || '',
  ]);
}

function logAndAlert_(classInstanceId, playerId, event, status, error, email, link) {
  const message = error instanceof Error ? error.message : String(error);
  logEvent_(classInstanceId, playerId, event, status, message, email, link);
  const adminEmail = PropertiesService.getScriptProperties()
    .getProperty(CONFIG.adminEmailProperty);
  if (isValidEmail_(adminEmail)) {
    MailApp.sendEmail({
      to: adminEmail,
      subject: 'Golden Boots automation alert: ' + event,
      body: [
        'Event: ' + event,
        'Class instance: ' + classInstanceId,
        'Player: ' + (playerId || 'N/A'),
        'Status: ' + status,
        'Details: ' + message,
      ].join('\n'),
    });
  }
}

function getPilotSpreadsheet_() {
  const id = PropertiesService.getScriptProperties()
    .getProperty(CONFIG.spreadsheetProperty);
  if (!id) {
    throw new Error('Run setupPilot before using the assessment workflow.');
  }
  return SpreadsheetApp.openById(id);
}
