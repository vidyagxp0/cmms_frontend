
import React, { useState } from "react";

const AdminPasswordPolicy = () => {

    // Store password policy values
    const [passwordPolicy, setPasswordPolicy] = useState({
        minLength: "",
        maxLength: "",
        expiryDays: "",
        uppercase: false,
        lowercase: false,
        numeric: false,
        specialCharacter: false,
        disallowWhitespace: false,
        preventReuse: false,
    });

    const [policySaved, setPolicySaved] = useState(false);

    // Store validation errors for individual fields
const [fieldErrors, setFieldErrors] = useState({
    minLength: "",
    maxLength: "",
    expiryDays: "",
});

    // Update password policy fields
    const handlePolicyChange = (field, value) => {
        setPasswordPolicy((prev) => ({
            ...prev,
            [field]: value,
        }));

        setPolicySaved(false);

        setFieldErrors((prev) => ({
    ...prev,
    [field]: "",
}));
    };

    // Validate password policy before saving
const handleSavePolicy = () => {
    const errors = {
        minLength: "",
        maxLength: "",
        expiryDays: "",
    };

    if (passwordPolicy.minLength === "") {
        errors.minLength = "Minimum length is required.";
    } else if (Number(passwordPolicy.minLength) < 1) {
        errors.minLength = "Minimum length must be at least 1.";
    }

    if (passwordPolicy.maxLength === "") {
        errors.maxLength = "Maximum length is required.";
    } else if (
        Number(passwordPolicy.maxLength) < Number(passwordPolicy.minLength)
    ) {
        errors.maxLength = "Maximum length must be greater than or equal to minimum length.";
    }

    if (passwordPolicy.expiryDays === "") {
        errors.expiryDays = "Password expiry days are required.";
    } else if (Number(passwordPolicy.expiryDays) < 1) {
        errors.expiryDays = "Expiry days must be at least 1.";
    }

    setFieldErrors(errors);

    if (Object.values(errors).some((error) => error !== "")) {
        setPolicySaved(false);
        return;
    }

    setPolicySaved(true);
};

    return (
        <div className="space-y-6">

            {/* Password Policy Heading */}
            <div>
                <h2 className="text-lg font-bold text-[#243238]">
                    Password Policy
                </h2>

                <p className="mt-2 text-sm text-[#788481]">
                    Configure password requirements for user accounts.
                </p>
            </div>

            {/* Password Length and Expiry Settings */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

                {/* Minimum Length */}
                <div>
                    <label className="mb-2 block text-sm font-semibold text-[#34443D]">
                        Minimum Length
                    </label>

                    <input
                        type="number"
                        min="1"
                        value={passwordPolicy.minLength}
                        onChange={(e) =>
                            handlePolicyChange("minLength", e.target.value)
                        }
                        placeholder="Enter minimum length"
                        className="w-full rounded-xl border border-[#D6D8D3] bg-white px-4 py-3 text-sm outline-none focus:border-[#56766D] focus:ring-2 focus:ring-[#56766D]/10"
                    />
                     {fieldErrors.minLength && (
    <p className="mt-1.5 text-xs font-medium text-red-600">
        {fieldErrors.minLength}
    </p>
)}
                </div>

               

                {/* Maximum Length */}
                <div>
                    <label className="mb-2 block text-sm font-semibold text-[#34443D]">
                        Maximum Length
                    </label>

                    <input
                        type="number"
                        min="1"
                        value={passwordPolicy.maxLength}
                        onChange={(e) =>
                            handlePolicyChange("maxLength", e.target.value)
                        }
                        placeholder="Enter maximum length"
                        className="w-full rounded-xl border border-[#D6D8D3] bg-white px-4 py-3 text-sm outline-none focus:border-[#56766D] focus:ring-2 focus:ring-[#56766D]/10"
                    />
                    {fieldErrors.maxLength && (
    <p className="mt-1.5 text-xs font-medium text-red-600">
        {fieldErrors.maxLength}
    </p>
)}
                    </div>


                {/* Password Expiry */}
                <div>
                    <label className="mb-2 block text-sm font-semibold text-[#34443D]">
                        Password Expiry (days)
                    </label>

                    <input
                        type="number"
                        min="1"
                        value={passwordPolicy.expiryDays}
                        onChange={(e) =>
                            handlePolicyChange("expiryDays", e.target.value)
                        }
                        placeholder="Enter expiry days"
                        className="w-full rounded-xl border border-[#D6D8D3] bg-white px-4 py-3 text-sm outline-none focus:border-[#56766D] focus:ring-2 focus:ring-[#56766D]/10"
                    />
                    {fieldErrors.expiryDays && (
    <p className="mt-1.5 text-xs font-medium text-red-600">
        {fieldErrors.expiryDays}
    </p>
)}
                </div>

            </div>

            {/* Password Requirements */}
            <div className="space-y-4">

                <div>
                    <h3 className="text-base font-bold text-[#34443D]">
                        Password Requirements
                    </h3>

                    <p className="mt-1 text-sm text-[#89938E]">
                        Select the password rules that users must follow.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">

                    {[
                        {
                            key: "uppercase",
                            label: "Require Uppercase Letter",
                            description: "Password must contain at least one uppercase letter (A-Z).",
                        },
                        {
                            key: "lowercase",
                            label: "Require Lowercase Letter",
                            description: "Password must contain at least one lowercase letter (a-z).",
                        },
                        {
                            key: "numeric",
                            label: "Require Numeric Character",
                            description: "Password must contain at least one number (0-9).",
                        },
                        {
                            key: "specialCharacter",
                            label: "Require Special Character",
                            description: "Password must contain at least one special character.",
                        },
                        {
                            key: "disallowWhitespace",
                            label: "Disallow Whitespaces",
                            description: "Spaces are not allowed in passwords.",
                        },
                        {
                            key: "preventReuse",
                            label: "Prevent Reusing Old Passwords",
                            description: "Users cannot reuse their previous passwords.",
                        },
                    ].map((item) => (
                        <label
                            key={item.key}
                            className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#DDE2DF] px-5 py-4 hover:bg-[#FAFBF9]"
                        >
                            <div>
                                <p className="text-sm font-semibold text-[#34443D]">
                                    {item.label}
                                </p>

                                <p className="mt-1 text-xs text-[#89938E]">
                                    {item.description}
                                </p>
                            </div>

                            <input
                                type="checkbox"
                                checked={passwordPolicy[item.key]}
                                onChange={(e) =>
                                    handlePolicyChange(item.key, e.target.checked)
                                }
                                className="h-5 w-5 shrink-0 cursor-pointer accent-[#56766D]"
                            />
                        </label>
                    ))}

                </div>
            </div>

            {/* Save Password Policy */}
            <div className="flex flex-col items-end gap-3 border-t border-[#E5E8E5] pt-5">

                {policySaved && (
                    <p className="text-sm font-medium text-green-600">
                        Password policy saved successfully!
                    </p>
                )}

                <button
                    type="button"
                    onClick={handleSavePolicy}
                    className="rounded-xl bg-[#56766D] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#405F54]"
                >
                    Save Policy
                </button>

            </div>

        </div>
    );
};

export default AdminPasswordPolicy;
