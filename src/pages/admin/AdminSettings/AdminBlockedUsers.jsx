
import React, { useState } from "react";
import { UserX, Unlock, Search } from "lucide-react";
import { toast } from "../../../components/common/Toast/toast";

const AdminBlockedUsers = () => {

    // Static blocked users demo data
    const [blockedUsers, setBlockedUsers] = useState([
        {
            id: 1,
            username: "E102",
            fullName: "Rahul Sharma",
            email: "rahul.sharma@example.com",
            role: "Contributor",
            blockedDate: "05 Dec 2026",
            reason: "Multiple failed login attempts",
        },
        {
            id: 2,
            username: "E115",
            fullName: "Priya Verma",
            email: "priya.verma@example.com",
            role: "Section Editor",
            blockedDate: "07 Dec 2026",
            reason: "Account temporarily suspended",
        },
        {
            id: 3,
            username: "E128",
            fullName: "Amit Patel",
            email: "amit.patel@example.com",
            role: "Technical Reviewer",
            blockedDate: "09 Dec 2026",
            reason: "Security policy violation",
        },
    ]);

    const [searchTerm, setSearchTerm] = useState("");

    // Store the selected user for unblock confirmation
const [selectedUserId, setSelectedUserId] = useState(null);

    // Open confirmation modal for selected user
const handleUnblock = (userId) => {
    setSelectedUserId(userId);
};


// Confirm unblock action and show success toast
const confirmUnblock = () => {
    setBlockedUsers((prevUsers) =>
        prevUsers.filter((user) => user.id !== selectedUserId)
    );

    setSelectedUserId(null);

    toast.success("User unblocked successfully!");
};

// Cancel unblock action
const cancelUnblock = () => {
    setSelectedUserId(null);
};

    // Filter users based on search input
    const filteredUsers = blockedUsers.filter((user) =>
        `${user.username} ${user.fullName} ${user.email} ${user.role}`
            .toLowerCase()
            .includes(searchTerm.toLowerCase())
    );

    return (
        <div className="w-full space-y-6">

            {/* Unblock Confirmation Modal */}
{selectedUserId !== null && (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 px-4">

        <div className="w-full max-w-md rounded-2xl border border-[#DCE5F2] bg-white p-6 shadow-2xl">

            {/* Modal Heading */}
            <div className="mb-5 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#3976D2]">
                    <Unlock size={24} />
                </div>

                <div>
                    <h3 className="text-lg font-bold text-[#1E293B]">
                        Confirm Unblock
                    </h3>
                    <p className="mt-1 text-xs text-[#64748B]">
                        User Account Action
                    </p>
                </div>
            </div>

            {/* Confirmation Message */}
            <p className="text-sm leading-6 text-[#475569]">
                Are you sure you want to unblock this user?
            </p>

            {/* Action Buttons */}
            <div className="mt-7 flex justify-end gap-3">

                <button
                    type="button"
                    onClick={cancelUnblock}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-semibold text-[#475569] transition hover:bg-[#F1F5F9]"
                >
                    Cancel
                </button>

                <button
                    type="button"
                    onClick={confirmUnblock}
                    className="rounded-lg bg-[#3976D2] px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-[#285EAE]"
                >
                    OK
                </button>

            </div>
        </div>
    </div>
)}

            {/* Page Heading */}
            <div>
                <h2 className="text-lg font-bold text-[#243238]">
                    Blocked Users
                </h2>
                <p className="mt-2 text-sm text-[#788481]">
                    View and manage blocked user accounts.
                </p>
            </div>

            {/* Summary and Search */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

                <p className="text-sm font-semibold text-[#34443D]">
                     Total Blocked Users: {blockedUsers.length}
                </p>

                <div className="relative w-full sm:max-w-xs">
                    <Search
                        size={18}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#89938E]"
                    />
                    <input
                        type="text"
                        placeholder="Search blocked users..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full rounded-xl border border-[#D6D8D3] py-3 pl-10 pr-4 text-sm outline-none focus:border-[#56766D]"
                    />
                </div>

            </div>

            {/* Blocked Users Table */}
            <div className="overflow-x-auto rounded-xl border border-[#D6D8D3]">

                <table className="w-full min-w-[900px] text-left">

                    <thead className="bg-[#F1F5F2]">
                        <tr>
                            {[
                                "Username",
                                "Full Name",
                                "Email",
                                "Role",
                                "Blocked Date",
                                "Reason",
                                "Action",
                            ].map((heading) => (
                                <th
                                    key={heading}
                                    className="px-4 py-4 text-xs font-bold text-[#405F54]"
                                >
                                    {heading}
                                </th>
                            ))}
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-[#E5E8E5] bg-white">

                        {filteredUsers.length > 0 ? (
                            filteredUsers.map((user) => (
                                <tr key={user.id} className="hover:bg-[#FAFBF9]">

                                    <td className="px-4 py-4 text-sm font-semibold text-[#34443D]">
                                        {user.username}
                                    </td>

                                    <td className="px-4 py-4 text-sm text-[#34443D]">
                                        {user.fullName}
                                    </td>

                                    <td className="px-4 py-4 text-sm text-[#788481]">
                                        {user.email}
                                    </td>

                                    <td className="px-4 py-4 text-sm text-[#34443D]">
                                        {user.role}
                                    </td>

                                    <td className="px-4 py-4 text-sm text-[#788481]">
                                        {user.blockedDate}
                                    </td>

                                    <td className="px-4 py-4 text-sm text-[#788481]">
                                        {user.reason}
                                    </td>

                                    <td className="px-4 py-4">
                                        <button
                                            type="button"
                                            onClick={() => handleUnblock(user.id)}
                                            className="inline-flex items-center gap-2 rounded-lg border border-[#C7D8D2] bg-[#E8F0ED] px-3 py-2 text-xs font-semibold text-[#405F54] transition hover:bg-[#DCEAE3]"
                                        >
                                            <Unlock size={14} />
                                            Unblock
                                        </button>
                                    </td>

                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td
                                    colSpan="7"
                                    className="px-4 py-10 text-center text-sm text-[#89938E]"
                                >
                                    No blocked users found.
                                </td>
                            </tr>
                        )}

                    </tbody>

                </table>
            </div>

        </div>
    );
};

export default AdminBlockedUsers;
