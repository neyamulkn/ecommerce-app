import CommonTooltip from "../Tooltip";
import RequiredMark from "./RequiredMark";

const InputLabel = ({ required = false, tooltipText = "", label = "" }) => {
    if (!label) {
        return null;
    }

    return (
        <div className="flex items-center gap-x-1.5 input-label input-label-color mb-1">
            <div className="flex items-center gap-1 capitalize">
                {label}
                {required ? <RequiredMark className="ml-0" /> : null}
            </div>
            {tooltipText && (
                <div style={{ position: "relative", display: "inline-flex", lineHeight: 1 }}>
                    <CommonTooltip tooltipText={tooltipText} placement="top" />
                </div>
            )}
        </div>
    );
};

export default InputLabel;
