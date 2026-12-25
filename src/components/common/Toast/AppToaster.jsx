import { Toaster } from "sonner";

// Where every toast in the app appears. Change it here to move all of them.
export const TOAST_POSITION = "top-center";

// Mounted once in App.jsx; shows the toasts raised with `toast` from ./toast.
const AppToaster = (props) => <Toaster position={TOAST_POSITION} richColors {...props} />;

export default AppToaster;
