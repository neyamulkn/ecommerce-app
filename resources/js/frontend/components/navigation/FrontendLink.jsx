import { Link } from "react-router-dom";

const EXTERNAL_PROTOCOL = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

export default function FrontendLink({ href = "#", target, rel, children, ...props }) {
    const destination = String(href || "#").trim() || "#";
    const safeRel = target === "_blank" ? rel || "noopener noreferrer" : rel;

    if (EXTERNAL_PROTOCOL.test(destination)) {
        return (
            <a href={destination} target={target} rel={safeRel} {...props}>
                {children}
            </a>
        );
    }

    return (
        <Link to={destination} target={target} rel={safeRel} {...props}>
            {children}
        </Link>
    );
}
