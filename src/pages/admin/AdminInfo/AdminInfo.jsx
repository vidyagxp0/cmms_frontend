import React,{useEffect, useState} from 'react';
import {User, Mail, ArrowLeft, ShieldCheck} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getProfile } from "../../../services/authApi";
import { useAuthStore } from "../../../store/authStore";

const AdminInfo = () => {
 
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);

const adminRole = user?.roles?.[0] || user?.roleType || "Admin";

  
  const [profileData,setProfileData]= useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [error, setError] = useState("")

  const fetchAdminProfile = async () => {
    try {
        setLoadingProfile(true);
        setError("");

        const response = await getProfile();

        const apiUser = response?.data?.data;

        if (apiUser) {
            setProfileData(apiUser);
        } else {
            setError("Admin profile data not found.");
        }

    } catch (error) {
        console.error("Failed to load admin profile:", error);

        setError(
            error?.response?.data?.message ||
            "Could not load admin profile."
        );

    } finally {
        setLoadingProfile(false);
    }
};

useEffect(() => {
    fetchAdminProfile();
}, []);

const handleBackToDashboard = () => {
    navigate("/admin/dashboard");
};

  // Loading condition
if (loadingProfile) {
    return (
        <div className="min-h-full bg-[#F1F0EB] p-6">
            <p className="text-sm font-medium text-[#56766D]">
                Loading Admin Profile...
            </p>
        </div>
    );
}

// Error condition
if (error) {
    return (
        <div className="min-h-full bg-[#F1F0EB] p-6">
            <div className="rounded-xl border border-red-200 bg-white p-6">
                <p className="mb-4 text-sm text-red-600">{error}</p>

                <button
                    onClick={handleBackToDashboard}
                    className="rounded-lg bg-[#56766D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#456258]"
                >
                    Back to Dashboard
                </button>
            </div>
        </div>
    );
}

return (
    <div className="mx-auto w-full max-w-7xl animate-fadeIn px-4 pb-10 sm:px-6 lg:px-8">

        {/* Page Header */}
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

            <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#C7D8D2] bg-[#E8F0ED] text-[#56766D]">
                    <User size={22} />
                </div>

                <div>
                    <h1 className="text-2xl font-bold text-[#243238]">
                        Admin Profile
                    </h1>
                    <p className="text-sm text-[#788481]">
                        Manage your account information
                    </p>
                </div>
            </div>

            {/* Back Button */}
            <button
                onClick={handleBackToDashboard}
                className="flex items-center justify-center gap-2 rounded-lg border border-[#D6D8D3] bg-white px-4 py-2.5 text-sm font-semibold text-[#40564F] shadow-sm transition hover:bg-[#E8F0ED]"
            >
                <ArrowLeft size={17} />
                Back to Dashboard
            </button>
        </div>

        {/* Profile Layout */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">

            {/* Left Profile Card */}
            <div className="relative overflow-hidden rounded-2xl border border-[#D6D8D3] bg-white p-6 shadow-sm lg:col-span-4">

                <div className="absolute right-0 top-0 h-28 w-28 rounded-bl-full bg-[#E8F0ED] opacity-70"></div>

                <div className="relative flex flex-col items-center text-center">

                    {/* Profile Avatar */}
                    <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full border-4 border-[#E8F0ED] bg-[#56766D] text-3xl font-bold text-white shadow-sm">
                        {profileData?.name?.charAt(0)?.toUpperCase() || "A"}
                    </div>

                    <h2 className="text-xl font-bold text-[#243238]">
                        {profileData?.name || "Admin"}
                    </h2>

                    <p className="mt-1 break-all text-sm text-[#788481]">
                        {profileData?.email || "N/A"}
                    </p>

                    <span className="mt-4 rounded-full border border-[#C7D8D2] bg-[#E8F0ED] px-4 py-1.5 text-xs font-semibold text-[#56766D]">
                        Admin Account
                    </span>

                    <div className="mt-6 w-full border-t border-[#E5E8E5] pt-5">
                        <div className="flex items-center justify-center gap-2 text-sm font-medium text-[#56766D]">
                            <ShieldCheck size={17} />
                            Active Account
                        </div>
                    </div>

                </div>
            </div>

            {/* Right Profile Details */}
            <div className="rounded-2xl border border-[#D6D8D3] bg-white p-6 shadow-sm lg:col-span-8">

                <div className="mb-6 border-b border-[#E5E8E5] pb-4">
                    <h2 className="text-lg font-bold text-[#243238]">
                        Profile Information
                    </h2>

                    <p className="mt-1 text-sm text-[#788481]">
                        Your personal account details
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

                    {/* Username */}
                    <div className="rounded-xl border border-[#DDE2DF] bg-[#FAFBF9] p-5">
                        <div className="mb-3 flex items-center gap-3">
                            <div className="rounded-lg bg-[#E8F0ED] p-2.5 text-[#56766D]">
                                <User size={19} />
                            </div>

                            <p className="text-xs font-bold uppercase tracking-wide text-[#8A9491]">
                                Username
                            </p>
                        </div>

                        <p className="break-words text-base font-semibold text-[#243238]">
                            {profileData?.name || "N/A"}
                        </p>
                    </div>

                    {/* Email */}
                    <div className="rounded-xl border border-[#DDE2DF] bg-[#FAFBF9] p-5">
                        <div className="mb-3 flex items-center gap-3">
                            <div className="rounded-lg bg-[#E8F0ED] p-2.5 text-[#56766D]">
                                <Mail size={19} />
                            </div>

                            <p className="text-xs font-bold uppercase tracking-wide text-[#8A9491]">
                                Email ID
                            </p>
                        </div>

                        <p className="break-all text-base font-semibold text-[#243238]">
                            {profileData?.email || "N/A"}
                        </p>
                    </div>

                    {/* Role */}
                    <div className="rounded-xl border border-[#DDE2DF] bg-[#FAFBF9] p-5">
                          <div className="mb-3 flex items-center gap-3">
                              <div className="rounded-lg bg-[#E8F0ED] p-2.5 text-[#56766D]">
                                  <ShieldCheck size={19} />
                              </div>

                              <p className="text-xs font-bold uppercase tracking-wide text-[#8A9491]">
                                  Role
                              </p>
                          </div>

                          <p className="break-words text-base font-semibold text-[#243238]">
                              {adminRole}
                          </p>
                      </div>

                </div>
            </div>

        </div>
    </div>
);
}

export default AdminInfo