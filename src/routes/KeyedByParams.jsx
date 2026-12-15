import { Fragment } from "react";
import { useParams } from "react-router-dom";

/**
 * Remounts its page whenever the route parameters change (e.g. going from
 * /preventive-maintenance-panel/17 to /preventive-maintenance-panel/18).
 *
 * React Router otherwise keeps the same component instance when only a
 * parameter changes, so a slow response for record 17 could arrive after
 * record 18 was opened and fill the form with the wrong record's data, and
 * state (form values, workflow stage, permissions) would briefly belong to
 * the previous record. With a fresh instance per record, responses for the
 * old instance are ignored by React and every load starts from clean state.
 */
const KeyedByParams = ({ children }) => {
    const params = useParams();
    return <Fragment key={JSON.stringify(params)}>{children}</Fragment>;
};

export default KeyedByParams;
