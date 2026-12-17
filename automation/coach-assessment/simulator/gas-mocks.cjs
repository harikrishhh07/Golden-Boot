'use strict';

// Minimal, dependency-free mocks of the Google Apps Script services used by
// ../Code.gs. They exist so the exact pilot script can be executed and
// demonstrated locally before (and while) it runs on script.google.com.

const crypto = require('crypto');

const OUTBOX = [];
const LOG_LINES = [];

function csv(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value === null || value === undefined ? '' : String(value);
}

class Range {
  constructor(sheet, row, column, numRows, numColumns) {
    this.sheet = sheet;
    this.row = row;
    this.column = column;
    this.numRows = numRows;
    this.numColumns = numColumns;
  }

  ensureCapacity() {
    const sheet = this.sheet;
    while (sheet.rows.length < this.row - 1 + this.numRows) {
      sheet.rows.push([]);
    }
    sheet.rows.forEach((row) => {
      while (row.length < this.column - 1 + this.numColumns) {
        row.push('');
      }
    });
  }

  getValues() {
    this.ensureCapacity();
    const out = [];
    for (let r = 0; r < this.numRows; r += 1) {
      const row = [];
      for (let c = 0; c < this.numColumns; c += 1) {
        const value = this.sheet.rows[this.row - 1 + r][this.column - 1 + c];
        row.push(value === undefined ? '' : value);
      }
      out.push(row);
    }
    return out;
  }

  getDisplayValues() {
    return this.getValues().map((row) => row.map(csv));
  }

  getValue() {
    return this.getValues()[0][0];
  }

  setValues(values) {
    this.ensureCapacity();
    for (let r = 0; r < values.length; r += 1) {
      for (let c = 0; c < values[r].length; c += 1) {
        this.sheet.rows[this.row - 1 + r][this.column - 1 + c] = values[r][c];
      }
    }
    return this;
  }

  setValue(value) {
    this.ensureCapacity();
    this.sheet.rows[this.row - 1][this.column - 1] = value;
    return this;
  }
}

class Sheet {
  constructor(name) {
    this.name = name;
    this.rows = [];
    this.frozenRows = 0;
  }

  getName() {
    return this.name;
  }

  setName(name) {
    this.name = name;
    return this;
  }

  getLastRow() {
    return this.rows.length;
  }

  setFrozenRows(count) {
    this.frozenRows = count;
  }

  appendRow(values) {
    this.rows.push(values.slice());
    return this;
  }

  getRange(row, column, numRows = 1, numColumns = 1) {
    return new Range(this, row, column, numRows, numColumns);
  }

  getDataRange() {
    const width = this.rows.reduce((max, row) => Math.max(max, row.length), 1);
    return new Range(this, 1, 1, Math.max(1, this.rows.length), width);
  }
}

class Spreadsheet {
  constructor(name, id) {
    this.id = id;
    this.name = name;
    this.sheets = [new Sheet('Sheet1')];
    this.url = 'https://docs.google.com/spreadsheets/d/' + id + '/edit';
  }

  getId() {
    return this.id;
  }

  getUrl() {
    return this.url;
  }

  getSheets() {
    return this.sheets;
  }

  getSheetByName(name) {
    return this.sheets.find((sheet) => sheet.getName() === name) || null;
  }

  insertSheet(name) {
    const sheet = new Sheet(name);
    this.sheets.push(sheet);
    return sheet;
  }
}

const spreadsheets = {};
const forms = {};

const SpreadsheetApp = {
  create(name) {
    const id = 'SIM-SS-' + crypto.randomUUID().slice(0, 8);
    const spreadsheet = new Spreadsheet(name, id);
    spreadsheets[id] = spreadsheet;
    return spreadsheet;
  },
  openById(id) {
    if (!spreadsheets[id]) {
      throw new Error('Unknown spreadsheet id: ' + id);
    }
    return spreadsheets[id];
  },
};

class FormItem {
  constructor(form, type, title) {
    this.form = form;
    this.type = type;
    this.title = title;
    this.id = form.nextItemId++;
    this.helpText = '';
    this.required = false;
    this.choices = [];
    this.bounds = [1, 5];
    this.labels = ['', ''];
  }

  getId() {
    return this.id;
  }

  getTitle() {
    return this.title;
  }

  getType() {
    return this.type;
  }

  setTitle(title) {
    this.title = title;
    return this;
  }

  setHelpText(text) {
    this.helpText = text;
    return this;
  }

  setRequired(required) {
    this.required = required;
    return this;
  }

  setChoiceValues(values) {
    this.choices = values.slice();
    return this;
  }

  setBounds(low, high) {
    this.bounds = [low, high];
    return this;
  }

  setLabels(low, high) {
    this.labels = [low, high];
    return this;
  }

  asTextItem() {
    return this;
  }

  asListItem() {
    return this;
  }

  createResponse(value) {
    return {
      itemId: this.id,
      title: this.title,
      response: csv(value),
    };
  }
}

class Form {
  constructor(title, id) {
    this.id = id;
    this.title = title;
    this.items = [];
    this.nextItemId = 1000;
    this.publishedUrl = 'https://docs.google.com/forms/d/e/' + id + '/viewform';
  }

  getId() {
    return this.id;
  }

  getPublishedUrl() {
    return this.publishedUrl;
  }

  getEditUrl() {
    return 'https://docs.google.com/forms/d/' + this.id + '/edit';
  }

  getItems() {
    return this.items.slice();
  }

  addTextItem() {
    return this.addItem('TEXT');
  }

  addParagraphTextItem() {
    return this.addItem('PARAGRAPH');
  }

  addListItem() {
    return this.addItem('LIST');
  }

  addScaleItem() {
    return this.addItem('SCALE');
  }

  addCheckboxItem() {
    return this.addItem('CHECKBOX');
  }

  addSectionHeaderItem() {
    return this.addItem('SECTION');
  }

  addItem(type) {
    const item = new FormItem(this, type, '');
    this.items.push(item);
    return item;
  }

  setTitle(title) {
    this.title = title;
    return this;
  }

  setDescription() {
    return this;
  }

  setConfirmationMessage() {
    return this;
  }

  setShowLinkToRespondAgain() {
    return this;
  }

  setDestination() {
    return this;
  }

  setAcceptingResponses() {
    return this;
  }

  setCollectEmail() {
    return this;
  }

  setAllowResponseEdits() {
    return this;
  }

  createResponse() {
    const form = this;
    return {
      entries: [],
      withItemResponse(itemResponse) {
        this.entries.push(itemResponse);
        return this;
      },
      toPrefilledUrl() {
        const query = this.entries
          .map((entry) => 'entry.' + entry.itemId + '=' + encodeURIComponent(entry.response))
          .join('&');
        return form.publishedUrl + '?' + query;
      },
    };
  }
}

const FormApp = {
  ItemType: {
    TEXT: 'TEXT', PARAGRAPH: 'PARAGRAPH', LIST: 'LIST', SCALE: 'SCALE',
    CHECKBOX: 'CHECKBOX', SECTION: 'SECTION',
  },
  DestinationType: { SPREADSHEET: 'SPREADSHEET' },
  create(title) {
    const id = 'SIM-FORM-' + crypto.randomUUID().slice(0, 8);
    const form = new Form(title, id);
    forms[id] = form;
    return form;
  },
  openById(id) {
    if (!forms[id]) {
      throw new Error('Unknown form id: ' + id);
    }
    return forms[id];
  },
};

const MailApp = {
  sendEmail(options) {
    OUTBOX.push({
      to: options.to,
      subject: options.subject,
      body: options.body,
    });
  },
};

const scriptProperties = {};

const PropertiesService = {
  getScriptProperties() {
    return {
      getProperty(key) {
        return Object.prototype.hasOwnProperty.call(scriptProperties, key)
          ? scriptProperties[key]
          : null;
      },
      setProperty(key, value) {
        scriptProperties[key] = String(value);
      },
    };
  },
};

const ScriptApp = {
  getProjectTriggers() {
    return [];
  },
  newTrigger(handler) {
    const terminal = { create() { LOG_LINES.push('trigger created: ' + handler); } };
    return {
      timeBased() {
        return {
          everyMinutes() {
            return terminal;
          },
        };
      },
      forForm() {
        return {
          onFormSubmit() {
            return terminal;
          },
        };
      },
    };
  },
};

const LockService = {
  getScriptLock() {
    return {
      tryLock() {
        return true;
      },
      waitLock() {},
      releaseLock() {},
    };
  },
};

const ADMIN_EMAIL = 'academy-admin@goldenboots.test';

const Session = {
  getEffectiveUser() {
    return { getEmail: () => ADMIN_EMAIL };
  },
};

const Utilities = {
  getUuid() {
    return crypto.randomUUID();
  },
  formatDate(date, timezone, format) {
    const iso = new Date(date).toISOString();
    return format
      .replace('yyyy', iso.slice(0, 4))
      .replace('MM', iso.slice(5, 7))
      .replace('dd', iso.slice(8, 10));
  },
  parseDate(text) {
    return new Date(text);
  },
};

const Logger = {
  log(message) {
    LOG_LINES.push(String(message));
  },
};

function buildFormResponse(sequence, fields) {
  const responses = Object.keys(fields).map((title) => ({
    getItem: () => ({ getTitle: () => title }),
    getResponse: () => {
      const value = fields[title];
      return Array.isArray(value) ? value.join(', ') : String(value);
    },
  }));
  return {
    getId: () => 'SIM-RESP-' + sequence,
    getTimestamp: () => new Date(),
    getItemResponses: () => responses,
  };
}

function sheetToCsv(sheet) {
  return sheet.rows
    .map((row) => row.map((value) => '"' + csv(value).replace(/"/g, '""') + '"').join(','))
    .join('\n');
}

module.exports = {
  SpreadsheetApp,
  FormApp,
  MailApp,
  PropertiesService,
  ScriptApp,
  LockService,
  Session,
  Utilities,
  Logger,
  OUTBOX,
  LOG_LINES,
  ADMIN_EMAIL,
  spreadsheets,
  buildFormResponse,
  sheetToCsv,
};
