// const CALIBRATED_BY_COLUMNS = [
//   {
//     key: "masterInstrumentReadings",
//     title: "Master Instrument Readings in",
//     type: "text",
//     placeholder: "Enter Master Instrument Readings",
//     minWidth: 180,
//     symbolic: true,
//     toggleable: true,
//     splitFields: [
//       { key: "masterInstrumentReadings1", placeholder: "Master Instrument Readings 1" },
//       { key: "masterInstrumentReadings2", placeholder: "Master Instrument Readings 2" }
//     ]
//   },
//   {
//     key: "unitUnderCalibrationReading",
//     title: "Unit Under Calibration Readings in",
//     type: "text",
//     placeholder: "Enter Unit Under Calibration Readings",
//     minWidth: 160,
//     symbolic: true,
//     toggleable: true,
//     splitFields: [
//       { key: "unitUnderCalibrationReading1", placeholder: "Unit Under Calibration Readings 1" },
//       { key: "unitUnderCalibrationReading2", placeholder: "Unit Under Calibration Readings 2" }
//     ]
//   },


//   {
//     key: "errorIn",
//     title: "Error in",
//     type: "text",
//     placeholder: "Auto-calculated",
//     minWidth: 160,
//     disabled: true,
// },

// ];



const CALIBRATED_BY_COLUMNS = [
  {
    key: "masterInstrumentReadings",
    title: "Master Instrument Readings in",
    type: "number",
    placeholder: "Enter Master Instrument Readings",
    minWidth: 180,
    symbolic: true,
    headerSymbolic: true,
    toggleable: true,
    splitFields: [
      {
        key: "masterInstrumentReadings1",
        placeholder: "Master Instrument Readings 1",
      },
      {
        key: "masterInstrumentReadings2",
        placeholder: "Master Instrument Readings 2",
      },
    ],
  },
  {
    key: "unitUnderCalibrationReading",
    title: "Unit Under Calibration Readings in",
    type: "number",
    placeholder: "Enter Unit Under Calibration Readings",
    minWidth: 160,
    symbolic: true,
    headerSymbolic: true,
    toggleable: true,
    splitFields: [
      {
        key: "unitUnderCalibrationReading1",
        placeholder: "Unit Under Calibration Readings 1",
      },
      {
        key: "unitUnderCalibrationReading2",
        placeholder: "Unit Under Calibration Readings 2",
      },
    ],
  },
  {
    key: "errorIn",
    title: "Error in",
    type: "text",
    placeholder: "Auto-calculated",
    minWidth: 160,
    disabled: true,

    // Automatically split when both reading columns are split.
    autoSplitWhen: [
      "masterInstrumentReadings",
      "unitUnderCalibrationReading",
    ],

    splitFields: [
      {
        key: "errorIn1",
        title: "Error in 1",
        placeholder: "Auto-calculated",
        disabled: true,
      },
      {
        key: "errorIn2",
        title: "Error in 2",
        placeholder: "Auto-calculated",
        disabled: true,
      },
    ],
  },
];



const CALIBRATION_RESULT_GRID = [
  // …unchanged…
  {
    key: "name",
    title: "Name",
    type: "text",
    placeholder: "Enter name",
    minWidth: 180,
  },
  {
    key: "IdNo",
    title: "ID NO.",
    type: "text",
    placeholder: "Enter ID No.",
    minWidth: 160,
  },
  {
    key: "accuracy",
    title: "Accuracy",
    type: "text",
    placeholder: "Enter Accuracy",
    minWidth: 160,
    toggleable: true,
    splitFields: [
      { key: "accuracy1", placeholder: "Accuracy 1" },
      { key: "accuracy2", placeholder: "Accuracy 2" }
    ]
  },
  {
    key: "range",
    title: "Range",
    type: "text",
    placeholder: "Enter Range",
    minWidth: 160,
    toggleable: true,
    splitFields: [
      { key: "range1", placeholder: "Range 1" },
      { key: "range2", placeholder: "Range 2" }
    ]
  },
  {
    key: "calibrationdoneDATE",
    title: "Calibration Done Date",
    type: "date",
    placeholder: "Enter Calibration Done Date",
    minWidth: 160,
    disabled: true,
  },
  {
    key: "calibrationNextDueDate",
    title: "Calibration Next Due Date",
    type: "date",
    placeholder: "Enter Calibration Next Due Date",
    minWidth: 160,
  },
];

export {
  CALIBRATED_BY_COLUMNS,
  CALIBRATION_RESULT_GRID,
};