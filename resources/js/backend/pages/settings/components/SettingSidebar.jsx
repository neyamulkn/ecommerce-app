const NavItem = ({ title = "", subtitle = "", isActive = false, onClick, icon: Icon }) => {
    return (
        <button
            type="button"
            title={`Open ${title} settings`}
            onClick={onClick}
            className="relative flex min-h-12 w-full cursor-pointer"
        >
            <div className="relative flex w-full">
                <div
                    className={`w-1 rounded-tl-br6 rounded-bl-br6 ${
                        isActive ? "bg-cPrimary600" : "bg-cGray50"
                    }`}
                />

                <div className="relative grow bg-cGray50 rounded-br6">
                    <div
                        className={`absolute inset-0 rounded-tr-br6 rounded-br-br6 ${
                            isActive ? "bg-cPrimary50" : "bg-transparent"
                        }`}
                    />
                    <div className="relative z-10 flex h-full w-full items-start gap-x-3 px-3 py-2.5">
                        {Icon && (
                            <Icon
                                size={18}
                                className="mt-0.5 shrink-0"
                                color={isActive ? "#2166F0" : "#535862"}
                            />
                        )}
                        <div className="min-w-0 text-left">
                            <p
                                className={`text-md-medium ${
                                    isActive ? "text-cPrimary700" : "text-cPageTitle"
                                }`}
                            >
                                {title}
                            </p>
                            {subtitle && (
                                <p className="mt-0.5 text-xs leading-4 text-body">{subtitle}</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </button>
    );
};

export default NavItem;
