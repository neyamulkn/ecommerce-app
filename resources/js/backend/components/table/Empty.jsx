const EmptyTable = ({
    title = "Default Title",
    description = "Default description text goes here.",
    button = <></>,
    svgImage,
}) => {
    return (
        <div className="size-full shadow-custom-inset dark:shadow-none rounded-r-xl flex flex-col items-center justify-center relative py-20">
            {svgImage}
            <div className="flex flex-col items-center mt-6">
                <h1 className="md:text-xl-semibold text-lg-semibold text-cGray800 px-2 text-center">
                    {title}
                </h1>
                <p className="max-w-md text-center text-cGray600 mt-2.5 text-sm-regular px-2 dark:text-cGray300">
                    {description}
                </p>
                <div className="mt-6">{button}</div>
            </div>
        </div>
    );
};

export default EmptyTable;
