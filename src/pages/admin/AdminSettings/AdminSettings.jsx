
import React, { useState } from "react";
import {
    ShieldCheck,
    UserX,
    LockKeyhole,
    Settings,
    ArrowLeft,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import AdminPasswordPolicy from "./AdminPasswordPolicy";
import AdminBlockedUsers from "./AdminBlockedUsers";
import AdminChangePassword from "./AdminChangePassword";

const AdminSettings = () => {
    // Navigate to Admin Dashboard
const navigate = useNavigate();

const handleBackToDashboard = () => {
    navigate("/admin/dashboard");
};

    // Store the currently selected settings tab
    const [activeTab, setActiveTab] = useState("passwordPolicy");

    // Available settings tabs
    const tabs = [
        {
            id: "passwordPolicy",
            label: "Password Policy",
            icon: ShieldCheck,
            description: "Configure password requirements",
        },
        {
            id: "blockedUsers",
            label: "Blocked Users",
            icon: UserX,
            description: "Manage blocked user accounts",
        },
        {
            id: "changePassword",
            label: "Change Password",
            icon: LockKeyhole,
            description: "Update your admin password",
        },
    ];

    // Display the selected component
    const renderContent = () => {
        switch (activeTab) {
            case "passwordPolicy":
                return <AdminPasswordPolicy />;

            case "blockedUsers":
                return <AdminBlockedUsers />;

            case "changePassword":
                return <AdminChangePassword />;

            default:
                return null;
        }
    };

    const currentTab = tabs.find(
        (tab) => tab.id === activeTab
    );

    const Icon = currentTab.icon;

    return (
        <div className="w-full space-y-6 pb-8">

            {/* Page Heading and Back Button */}
<div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

    {/* Page Heading - Left Side */}
    <div className="flex items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#C7D8D2] bg-[#E8F0ED] text-[#56766D]">
            <Settings size={22} />
        </div>

        <div>
            <h1 className="text-2xl font-bold text-[#243238]">
                Admin Settings
            </h1>
        </div>
    </div>

    {/* Back Button - Right Side */}
    <button
        type="button"
        onClick={handleBackToDashboard}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#C7D8D2] bg-white px-4 py-2.5 text-sm font-semibold text-[#405F54] shadow-sm transition hover:bg-[#E8F0ED]"
    >
        <ArrowLeft size={17} />
        Back to Dashboard
    </button>

</div>

            {/* Settings Navigation */}
            <div className="rounded-2xl border border-[#D6D8D3] bg-white p-3 shadow-sm">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">

                    {tabs.map((tab) => {
                        const TabIcon = tab.icon;
                        const isActive = activeTab === tab.id;

                        return (

                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex min-h-[76px] items-center gap-3 rounded-xl border px-5 py-4 text-left transition-all duration-200 ${
                                    isActive
                                        ? "border-[#56766D] bg-[#E8F0ED] shadow-sm"
                                        : "border-transparent bg-[#FAFBF9] hover:border-[#C7D8D2] hover:bg-[#F1F6F3]"
                                }`}
                            >
                                <div
                                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                                        isActive
                                            ? "bg-[#56766D] text-white"
                                            : "bg-[#E8F0ED] text-[#56766D]"
                                    }`}
                                >
                                    <TabIcon size={20} />
                                </div>

                                <div className="min-w-0">
                                    <p
                                        className={`text-sm font-bold ${
                                            isActive
                                                ? "text-[#405F54]"
                                                : "text-[#34443D]"
                                        }`}
                                    >
                                        {tab.label}
                                    </p>

                                    <p className="mt-1 text-xs text-[#89938E]">
                                        {tab.description}
                                    </p>
                                </div>
                            </button>
                        );
                    })}

                </div>
            </div>

            {/* Selected Tab Content */}
            <div className="min-h-[380px] rounded-2xl border border-[#D6D8D3] bg-white shadow-sm">

                {/* Content Header */}
                <div className="border-b border-[#E5E8E5] px-6 py-5 sm:px-8">
                    <div className="flex items-center gap-3">

                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F0ED] text-[#56766D]">
                            <Icon size={19} />
                        </div>

                        <div>
                            <h2 className="text-base font-bold text-[#243238]">
                                {currentTab.label}
                            </h2>

                            <p className="mt-1 text-xs text-[#89938E]">
                                {currentTab.description}
                            </p>
                        </div>

                    </div>
                </div>

                {/* Component Content */}
                <div className="px-6 py-8 sm:px-8 sm:py-10">
                    {renderContent()}
                </div>

            </div>

        </div>
    );
};

export default AdminSettings;
