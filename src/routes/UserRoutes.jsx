import { Routes, Route, Navigate } from "react-router-dom";
import { lazyPage } from "./lazyPage";

import UserLayout from "../components/layout/UserLayout/UserLayout";
const UnPreventivePlannerCreate = lazyPage(() => import("../pages/user/UnPlannedPreventive/UnPreventivePlannerCreate"), { group: "UnPlannedPreventive" });
const UnPreventivePlannerDashboard = lazyPage(() => import("../pages/user/UnPlannedPreventive/UnPreventivePlannerDashboard"), { group: "UnPlannedPreventive", kind: "dashboard" });
const UnPreventivePlannerPanel = lazyPage(() => import("../pages/user/UnPlannedPreventive/UnPreventivePlannerPanel"), { group: "UnPlannedPreventive" });
const UnPreventiveMaintenanceCreate = lazyPage(() => import("../pages/user/UnPlannedPreventive/UnPreventiveMaintenanceCreate"), { group: "UnPlannedPreventive" });
const UnPreventiveMaintenancePanel = lazyPage(() => import("../pages/user/UnPlannedPreventive/UnPreventiveMaintenancePanel"), { group: "UnPlannedPreventive" });
const UnPreventivePlannerAudit = lazyPage(() => import("../pages/user/UnPlannedPreventive/UnPreventivePlannerAudit"), { group: "UnPlannedPreventive" });
const UnPreventiveMaintenanceAudit = lazyPage(() => import("../pages/user/UnPlannedPreventive/UnPreventiveMaintenanceAudit"), { group: "UnPlannedPreventive" });
const UnCalibrationAudit = lazyPage(() => import("../pages/user/UnPlannedCalibration/UnCalibrationAudit"), { group: "UnPlannedCalibration" });
const UnCalibrationManagementAudit = lazyPage(() => import("../pages/user/UnPlannedCalibration/UnCalibrationManagementAudit"), { group: "UnPlannedCalibration" });
const UserDashboard = lazyPage(() => import("../pages/user/UserDashboard/UserDashboard"), { group: "UserDashboard", kind: "dashboard" });
const ProcessPage = lazyPage(() => import("../pages/user/ProcessPage/ProcessPage"), { group: "ProcessPage" });
const EquipDashboard = lazyPage(() => import("../pages/user/Equipment/EquipDashboard"), { group: "Equipment", kind: "dashboard" });
const EquipmentPanel = lazyPage(() => import("../pages/user/Equipment/EquipmentPanel"), { group: "Equipment" });
const EngineeringDashboard = lazyPage(() => import("../pages/user/Engineering/EngineeringDashboard"), { group: "CalibrationPlanner", kind: "dashboard" });
const UserProfile = lazyPage(() => import("../pages/user/UserProfile/UserProfile"), { group: "UserProfile" });
const UserSetting = lazyPage(() => import("../pages/user/UserProfile/UserSetting"), { group: "UserProfile" });
const CreateCalibration = lazyPage(() => import("../pages/user/CalibrationPlanner/CreateCalibration"), { group: "CalibrationPlanner" });
const CalibrationPanel = lazyPage(() => import("../pages/user/CalibrationPlanner/CalibrationPanel"), { group: "CalibrationPlanner" });
const Audit = lazyPage(() => import("../pages/user/Audit/Audit"), { group: "CalibrationPlanner" });
const CalibrationChild = lazyPage(() => import("../pages/user/CalibrationPlanner/CalibrationChild"), { group: "CalibrationPlanner" });
const CalibrationChildPanel = lazyPage(() => import("../pages/user/CalibrationPlanner/CalibrationChildPanel"), { group: "CalibrationPlanner" });
const CreateEquipment = lazyPage(() => import("../pages/user/Equipment/CreateEquipment"), { group: "Equipment" });
const ManagementDashboard = lazyPage(() => import("../pages/user/CalibrationManagement/ManagementDashorad"), { group: "CalibrationPlanner", kind: "dashboard" });
const PreventivePlannerDashboard = lazyPage(() => import("../pages/user/PreventiveMaintence/PreventivePlannerDashboard"), { group: "PreventiveMaintence", kind: "dashboard" });
const PreventiveMaintenanceDashboard = lazyPage(() => import("../pages/user/PreventiveMaintence/PreventiveMaintenanceDashboard "), { group: "PreventiveMaintence", kind: "dashboard" });
const PreventivePlannerCreate = lazyPage(() => import("../pages/user/PreventiveMaintence/PreventivePlannerCreate"), { group: "PreventiveMaintence" });
const PreventivePlannerPanel = lazyPage(() => import("../pages/user/PreventiveMaintence/PreventivePlannerPanel"), { group: "PreventiveMaintence" });
const PreventiveMaintenanceCreate = lazyPage(() => import("../pages/user/PreventiveMaintence/PreventiveMaintenanceCreate"), { group: "PreventiveMaintence" });
const PreventiveMaintenancePanel = lazyPage(() => import("../pages/user/PreventiveMaintence/PreventiveMaintenancePanel"), { group: "PreventiveMaintence" });
const CalibrationManagmentAudit = lazyPage(() => import("../pages/user/Audit/CalibrationManagmentAudit"), { group: "CalibrationPlanner" });
// import FieldInstrumetsDashboard from "../pages/user/FieldInstruments/FieldInstrumetsDashboard";
const CreateFieldInstruments = lazyPage(() => import("../pages/user/FieldInstruments/CreateFieldInstruments"), { group: "FieldInstruments" });
const FIeldInstrumentsPanel = lazyPage(() => import("../pages/user/FieldInstruments/FIeldInstrumentsPanel"), { group: "FieldInstruments" });
const EquipmentAudit = lazyPage(() => import("../pages/user/Equipment/EquipmentAudit"), { group: "Equipment" });
const FieldInstrumentAudit = lazyPage(() => import("../pages/user/FieldInstruments/FieldInstrumentAudit"), { group: "FieldInstruments" });
const FieldInstrumentPlannerDashboard = lazyPage(() => import("../pages/user/FieldInstrumentPlanner/FieldInstrumentPlannerDashboard"), { group: "FieldInstrumentPlanner", kind: "dashboard" });
const FieldInstrumentPlannerCreate = lazyPage(() => import("../pages/user/FieldInstrumentPlanner/FieldInstrumentPlannerCreate"), { group: "FieldInstrumentPlanner" });
const FieldInstrumentsPlannerPanel = lazyPage(() => import("../pages/user/FieldInstrumentPlanner/FieldInstrumentsPlannerPanel"), { group: "FieldInstrumentPlanner" });
const FieldInstrumetsDashboard = lazyPage(() => import("../pages/user/FieldInstruments/FieldInstrumetsDashboard"), { group: "FieldInstruments", kind: "dashboard" });
const FieldInstrumentsPlannerAudit = lazyPage(() => import("../pages/user/FieldInstrumentPlanner/FieldInstrumentsPlannerAudit"), { group: "FieldInstrumentPlanner" });
const PreventivePlannerAudit = lazyPage(() => import("../pages/user/PreventiveMaintence/PreventivePlannerAudit"), { group: "PreventiveMaintence" });
const PreventiveMaintenanceAudit = lazyPage(() => import("../pages/user/PreventiveMaintence/PreventiveMaintenanceAudit"), { group: "PreventiveMaintence" });
const InstrumentCalibrationDashboard = lazyPage(() => import("../pages/user/FieldInstrumentCalibration/InstrumentCalibrationDashboard"), { group: "FieldInstrumentCalibration", kind: "dashboard" });
const InstrumentCalibrationCreate = lazyPage(() => import("../pages/user/FieldInstrumentCalibration/InstrumentCalibrationCreate"), { group: "FieldInstrumentCalibration" });
const InstrumentsCalibrationPanel = lazyPage(() => import("../pages/user/FieldInstrumentCalibration/InstrumentsCalibrationPanel"), { group: "FieldInstrumentCalibration" });
const InstrumentsCalibrationAudit = lazyPage(() => import("../pages/user/FieldInstrumentCalibration/InstrumentsCalibrationAudit"), { group: "FieldInstrumentCalibration" });
const SpareInstrumentDashboard = lazyPage(() => import("../pages/user/SpareInstrumentMaster/SpareInstrumentDashboard"), { group: "SpareInstrumentMaster", kind: "dashboard" });
const SpareInstrumentCreate = lazyPage(() => import("../pages/user/SpareInstrumentMaster/SpareInstrumentCreate"), { group: "SpareInstrumentMaster" });
const SpareInstrumentPanel = lazyPage(() => import("../pages/user/SpareInstrumentMaster/SpareInstrumentPanel"), { group: "SpareInstrumentMaster" });
const SpareInstrumentAudit = lazyPage(() => import("../pages/user/SpareInstrumentMaster/SpareInstrumentAudit"), { group: "SpareInstrumentMaster" });
const ImportMasterEquipmentData = lazyPage(() => import("../pages/user/ImportMasterEquipmentData/ImportMasterEquipmentData"), { group: "ImportMasterEquipmentData" });
const EquipmentMasterDashboard = lazyPage(() => import("../pages/user/EquipmentMaster/EquipmentMasterDashboard"), { group: "EquipmentMaster", kind: "dashboard" });
const EquipmentMasterCreate = lazyPage(() => import("../pages/user/EquipmentMaster/EquipmentMasterCreate"), { group: "EquipmentMaster" });
const EquipmentMasterPanel = lazyPage(() => import("../pages/user/EquipmentMaster/EquipmentMasterPanel"), { group: "EquipmentMaster" });
const EquipmentMasterAudit = lazyPage(() => import("../pages/user/EquipmentMaster/EquipmentMasterAudit"), { group: "EquipmentMaster" });
const AddendumPreventivePlannerDashboard = lazyPage(() => import("../pages/user/AddendumPreventivePlanner/AddendumPreventivePlannerDashboard"), { group: "AddendumPreventivePlanner", kind: "dashboard" });
const AddendumPreventivePlannerCreate = lazyPage(() => import("../pages/user/AddendumPreventivePlanner/AddendumPreventivePlannerCreate"), { group: "AddendumPreventivePlanner" });
const AddendumPreventivePlannerPanel = lazyPage(() => import("../pages/user/AddendumPreventivePlanner/AddendumPreventivePlannerPanel"), { group: "AddendumPreventivePlanner" });
const AddendumPreventivePlannerAudit = lazyPage(() => import("../pages/user/AddendumPreventivePlanner/AddendumPreventivePlannerAudit"), { group: "AddendumPreventivePlanner" });
const AddendumCalibrationChildAudit = lazyPage(() => import("../pages/user/AddendumChildCalibration/AddendumCalibrationChildAudit"), { group: "AddendumChildCalibration" });
const AddendumCalibrationChildCreate = lazyPage(() => import("../pages/user/AddendumChildCalibration/AddendumCalibrationChildCreate"), { group: "AddendumChildCalibration" });
const AddendumCalibrationChildPanel = lazyPage(() => import("../pages/user/AddendumChildCalibration/AddendumCalibrationChildPanel"), { group: "AddendumChildCalibration" });
const AddendumCalibrationChildDashboard = lazyPage(() => import("../pages/user/AddendumChildCalibration/AddendumCalibrationChildDashboard"), { group: "AddendumChildCalibration", kind: "dashboard" });
const AddendumPreventiveChildPanel = lazyPage(() => import("../pages/user/AddendumPreventiveChild/AddendumPreventiveChildPanel"), { group: "AddendumPreventiveChild" });
const AddendumPreventiveChildCreate = lazyPage(() => import("../pages/user/AddendumPreventiveChild/AddendumPreventiveChildCreate"), { group: "AddendumPreventiveChild" });
const AddendumPreventiveChildAudit = lazyPage(() => import("../pages/user/AddendumPreventiveChild/AddendumPreventiveChildAudit"), { group: "AddendumPreventiveChild" });
const AddendumPreventiveChildDashboard = lazyPage(() => import("../pages/user/AddendumPreventiveChild/AddendumPreventiveChildDashboard"), { group: "AddendumPreventiveChild", kind: "dashboard" });
const UnPlannedCalibrationDashboard = lazyPage(() => import("../pages/user/UnPlannedCalibration/UnCalibrationDashboard"), { group: "UnPlannedCalibration", kind: "dashboard" });
const UnCreateCalibration = lazyPage(() => import("../pages/user/UnPlannedCalibration/UnCreateCalibration"), { group: "UnPlannedCalibration" });
const UnCreateCalibrationPanel = lazyPage(() => import("../pages/user/UnPlannedCalibration/UnCalibrationPanel"), { group: "UnPlannedCalibration" });
const UnCalibrationChild = lazyPage(() => import("../pages/user/UnPlannedCalibration/UnCalibrationChild"), { group: "UnPlannedCalibration" });
const UnCalibrationChildPanel = lazyPage(() => import("../pages/user/UnPlannedCalibration/UnCalibrationChildPanel"), { group: "UnPlannedCalibration" });
const NotificationList = lazyPage(() => import("../pages/user/Notification/NotificationList"), { group: "Notification" });

function UserRoutes() {
  return (
    <Routes>
      <Route element={<UserLayout />}>
        <Route index element={<Navigate to="equipment-dashboard" replace />} />
        <Route path="user-profile" element={<UserProfile />} />
        <Route path="user-setting" element={<UserSetting />} />

        <Route path="cmms-dashboard" element={<UserDashboard />} />
        <Route path="create-record" element={<ProcessPage />} />
        <Route path="calibration-planner-audit/:recordId" element={<Audit />} />
        <Route path="audit-calibration-management/:recordId" element={<CalibrationManagmentAudit />} />

        {/* Equipment Routes*/}
        <Route path="equipment-dashboard" element={<EquipDashboard />} />
        <Route path="create-equipment" element={<CreateEquipment />} />
        <Route path="equipment-panel/:id" element={<EquipmentPanel/>} />
        <Route path="instrument-master-audit/:id" element={<EquipmentAudit/>} />


        {/* Instruments Routes*/}
        <Route path="field-instruments-dashboard" element={<FieldInstrumetsDashboard />} />
        <Route path="create-field-instruments" element={<CreateFieldInstruments />} />
        <Route path="field-instruments-panel/:id" element={<FIeldInstrumentsPanel />} />
        <Route path="field-instruments-audit/:id" element={<FieldInstrumentAudit />} />

        {/* Engineering and Calibration Routes*/}
        <Route path="engineering-dashboard" element={<EngineeringDashboard />} />
        <Route path="calibration-planner-create/:processId" element={<CreateCalibration />} />
        <Route path="calibration-planner-panel/:recordId" element={<CalibrationPanel/>} />
        
        {/* Engineering and Calibration Child Routes*/}
        <Route path="calibration-management-create/:processId/:recordId" element={<CalibrationChild/>} />
        <Route path="calibration-management-panel/:recordId" element={<CalibrationChildPanel/>} />
        <Route path="calibration-management-dashboard" element={<ManagementDashboard />} />

        {/* Preventive Maintenance Routes*/}
        <Route path="preventive-planner-dashboard" element={<PreventivePlannerDashboard />} />
        <Route path="preventive-planner-audit/:recordId" element={<PreventivePlannerAudit />} />
        <Route path="preventive-maintenance-dashboard" element={<PreventiveMaintenanceDashboard />} />
        <Route path="preventive-maintenance-audit/:recordId" element={<PreventiveMaintenanceAudit />} />
        <Route path="preventive-maintenance-planner-create/:processId" element={<PreventivePlannerCreate />} />
        <Route path="preventive-maintenance-planner-panel/:recordId" element={<PreventivePlannerPanel />} />
        <Route path="preventive-maintenance-create/:processId/:recordId" element={<PreventiveMaintenanceCreate  />} />
        <Route path="preventive-maintenance-panel/:recordId" element={<PreventiveMaintenancePanel  />} />

        {/* Unplanned Preventive Routes*/}
        <Route path="unplanned-preventive-planner-dashboard" element={<UnPreventivePlannerDashboard />} />
        <Route path="unplanned-preventive-planner-create/:processId" element={<UnPreventivePlannerCreate />} />
        <Route path="unplanned-preventive-planner-panel/:recordId" element={<UnPreventivePlannerPanel />} />
        <Route path="unplanned-preventive-maintenance-create/:processId/:recordId" element={<UnPreventiveMaintenanceCreate  />} />
        <Route path="unplanned-preventive-maintenance-panel/:recordId" element={<UnPreventiveMaintenancePanel  />} />
        <Route path="unplanned-preventive-planner-audit/:recordId" element={<UnPreventivePlannerAudit />} />
        <Route path="unplanned-preventive-maintenance-audit/:recordId" element={<UnPreventiveMaintenanceAudit />} />



                {/* Field Instrument Planner Routes*/}
        <Route path="field-instrument-planner-dashboard" element={<FieldInstrumentPlannerDashboard />} />
        <Route path="field-instrument-planner-create/:processId" element={<FieldInstrumentPlannerCreate />} />
        <Route path="field-instruments-planner-panel/:recordId" element={<FieldInstrumentsPlannerPanel />} /> 
        <Route path="field-instruments-planner-audit/:recordId" element={<FieldInstrumentsPlannerAudit />} /> 

        {/* Field Instrument Calibration Routes*/}
        <Route path="field-instrument-calibration-addendum-dashboard" element={<InstrumentCalibrationDashboard />} />
        <Route path="field-instrument-calibration-addendum-create/:processId" element={<InstrumentCalibrationCreate />} />
        <Route path="field-instrument-calibration-addendum-panel/:recordId" element={<InstrumentsCalibrationPanel />} /> 
        <Route path="field-instrument-calibration-addendum-audit/:recordId" element={<InstrumentsCalibrationAudit />} /> 

        {/* Spare Instrument Calibration Routes*/}
        <Route path="spare-instrument-calibration-master-dashboard" element={<SpareInstrumentDashboard />} />
        <Route path="spare-instrument-calibration-master-create" element={<SpareInstrumentCreate />} />
        <Route path="spare-instrument-calibration-master-panel/:id" element={<SpareInstrumentPanel />} /> 
        <Route path="spare-instrument-calibration-master-audit/:recordId" element={<SpareInstrumentAudit />} /> 

        {/* Equipment Master Routes*/}
        <Route path="equipment-master-dashboard" element={<EquipmentMasterDashboard />} />
        <Route path="equipment-master-create" element={<EquipmentMasterCreate />} />
        <Route path="equipment-master-panel/:id" element={<EquipmentMasterPanel />} /> 
        <Route path="equipment-master-audit/:recordId" element={<EquipmentMasterAudit />} /> 

        {/*  Addendum Preventive Planner Routes*/}
        <Route path="addendum-preventive-planner-dashboard" element={<AddendumPreventivePlannerDashboard />} />
        <Route path="addendum-preventive-planner-create/:processId" element={<AddendumPreventivePlannerCreate />} />
        <Route path="addendum-preventive-planner-panel/:recordId" element={<AddendumPreventivePlannerPanel />} /> 
        <Route path="addendum-preventive-planner-audit/:recordId" element={<AddendumPreventivePlannerAudit />} /> 

        {/*  Addendum Calibration Child Routes*/}
        <Route path="addendum-calibration-management-dashboard" element={<AddendumCalibrationChildDashboard />} />
        <Route path="addendum-calibration-management-create/:processId" element={<AddendumCalibrationChildCreate />} />
        <Route path="addendum-calibration-management-panel/:recordId" element={<AddendumCalibrationChildPanel />} /> 
        <Route path="addendum-calibration-management-audit/:recordId" element={<AddendumCalibrationChildAudit />} /> 

        {/*  Addendum Preventive Child Routes*/}
        <Route path="addendum-preventive-management-dashboard" element={<AddendumPreventiveChildDashboard />} />
        <Route path="addendum-preventive-management-create/:processId" element={<AddendumPreventiveChildCreate />} />
        <Route path="addendum-preventive-management-panel/:recordId" element={<AddendumPreventiveChildPanel />} /> 
        <Route path="addendum-preventive-management-audit/:recordId" element={<AddendumPreventiveChildAudit />} /> 

        {/*  Unplanned Calibration Routes*/}
        <Route path="unplanned-calibration-dashboard" element={<UnPlannedCalibrationDashboard />} />
        <Route path="unplanned-calibration-create/:processId" element={<UnCreateCalibration />} />
        <Route path="unplanned-calibration-panel/:recordId" element={<UnCreateCalibrationPanel />} /> 
        <Route path="unplanned-calibration-planner-audit/:recordId" element={<UnCalibrationAudit />} />

        {/*  Unplanned Calibration Management Routes*/}
        <Route path="unplanned-calibration-management-create/:processId/:recordId" element={<UnCalibrationChild />} />
        <Route path="unplanned-calibration-management-panel/:recordId" element={<UnCalibrationChildPanel />} />
        <Route path="unplanned-calibration-management-audit/:recordId" element={<UnCalibrationManagementAudit />} />

        {/* <Route path="unplanned-calibration-management-dashboard" element={<ManagementDashboard />} /> */}
        {/* <Route path="unplanned-calibration-audit/:recordId" element={<UnPlannedCalibrationAudit />} />  */}

        
        {/* Import Master Equipment Data and Notifcations Routes*/}
        <Route path="import-master-equipment-data" element={<ImportMasterEquipmentData />} />
        <Route path="notification-list" element={<NotificationList />} />

      </Route>
    </Routes>
  );
}

export default UserRoutes;
