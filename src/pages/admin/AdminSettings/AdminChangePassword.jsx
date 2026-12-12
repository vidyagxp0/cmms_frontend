
import React, { useState } from "react";
import { LockKeyhole, Eye, EyeOff, CheckCircle } from "lucide-react";

const AdminChangePassword = () => {

    const [formData, setFormData] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
    });

    const [showPasswords, setShowPasswords] = useState({
        current: false,
        new: false,
        confirm: false,
    });

    const [message, setMessage] = useState("");

    // Update password form fields
    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));

        setMessage("");
    };

    // Toggle password visibility
    const togglePasswordVisibility = (field) => {
        setShowPasswords((prev) => ({
            ...prev,
            [field]: !prev[field],
        }));
    };

    // Validate password form
    const handleSubmit = (e) => {
        e.preventDefault();

        if (
            !formData.currentPassword ||
            !formData.newPassword ||
            !formData.confirmPassword
        ) {
            setMessage("Please fill in all fields.");
            return;
        }

        if (formData.newPassword.length < 8) {
            setMessage("New password must contain at least 8 characters.");
            return;
        }

        if (formData.newPassword !== formData.confirmPassword) {
            setMessage("New password and confirm password do not match.");
            return;
        }

        if (formData.currentPassword === formData.newPassword) {
            setMessage("New password must be different from current password.");
            return;
        }

        setMessage("Password validation successful. Backend integration is pending.");

        setFormData({
            currentPassword: "",
            newPassword: "",
            confirmPassword: "",
        });
    };

    // Reusable password input
    const renderPasswordField = (label, name, visibilityKey, placeholder) => (
        <div>
            <label className="mb-2 block text-sm font-semibold text-[#34443D]">
                {label}
            </label>

            <div className="relative">
                <input
                    type={showPasswords[visibilityKey] ? "text" : "password"}
                    name={name}
                    value={formData[name]}
                    onChange={handleChange}
                    placeholder={placeholder}
                    className="w-full rounded-xl border border-[#D6D8D3] px-4 py-3 pr-12 text-sm outline-none transition focus:border-[#56766D] focus:ring-2 focus:ring-[#E8F0ED]"
                />

                <button
                    type="button"
                    onClick={() => togglePasswordVisibility(visibilityKey)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#788481]"
                >
                    {showPasswords[visibilityKey] ? (
                        <EyeOff size={18} />
                    ) : (
                        <Eye size={18} />
                    )}
                </button>
            </div>
        </div>
    );

    return (
        <div className="w-full space-y-6">

            {/* Page Description */}
            <div>
                <h2 className="text-lg font-bold text-[#243238]">
                    Change Password
                </h2>

                <p className="mt-2 text-sm text-[#788481]">
                    Update your current administrator password.
                </p>
            </div>

            {/* Password Form */}
            <form onSubmit={handleSubmit} className="w-full space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

                {renderPasswordField(
                    "Current Password",
                    "currentPassword",
                    "current",
                    "Enter current password"
                )}

                {renderPasswordField(
                    "New Password",
                    "newPassword",
                    "new",
                    "Enter new password"
                )}

                {renderPasswordField(
                    "Confirm New Password",
                    "confirmPassword",
                    "confirm",
                    "Re-enter new password"
                )}
                </div>

                {/* Validation Message */}
                {message && (
                    <div className="flex items-start gap-2 rounded-xl border border-[#C7D8D2] bg-[#E8F0ED] p-4 text-sm text-[#405F54]">
                        <CheckCircle size={18} className="shrink-0" />
                        <p>{message}</p>
                    </div>
                )}

                {/* Submit Button */}
                <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#56766D] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#405F54]"
                >
                    <LockKeyhole size={17} />
                    Update Password
                </button>

            </form>

        </div>
    );
};

export default AdminChangePassword;
