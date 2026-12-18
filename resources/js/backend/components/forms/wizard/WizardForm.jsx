import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { Children, isValidElement, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@backend/components/ui/button";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import { cn } from "@backend/lib/utils";

const DEFAULT_STEP_COLOR = "#58BFE7";
const COMPLETED_STEP_COLOR = "#9FD423";

function WizardForm({
    formRef: externalFormRef,
    initialStep = 0,
    orientation = "horizontal",
    className,
    formClassName,
    headerClassName,
    bodyClassName,
    footerClassName,
    footerInfo = null,
    stepColor = DEFAULT_STEP_COLOR,
    completedColor = COMPLETED_STEP_COLOR,
    previousLabel = "Previous",
    nextLabel = "Next",
    submitLabel = "Submit",
    draftLabel = "Save Draft",
    cancelLabel = "Cancel",
    showStepCounter = true,
    showFooter = true,
    allowStepClick = true,
    actionsDisabled = false,
    validateOnNext = true,
    noValidate = true,
    autoRequiredLabels = true,
    onStepChange,
    onValidateStep,
    onValidateSubmit,
    onCancel,
    onDraft,
    onSubmit,
    children,
}) {
    const safeSteps = useMemo(() => getStepsFromSections(children), [children]);
    const [activeStep, setActiveStep] = useState(() => clampStep(initialStep, safeSteps.length));
    const [errors, setErrors] = useState({});
    const formRef = useRef(null);

    const setFormRef = useCallback(
        (node) => {
            formRef.current = node;

            if (!externalFormRef) return;

            if (typeof externalFormRef === "function") {
                externalFormRef(node);
                return;
            }

            externalFormRef.current = node;
        },
        [externalFormRef]
    );

    const activeStepData = safeSteps[activeStep];
    const activeStepColor = activeStepData?.color ?? stepColor;
    const currentPreviousLabel = activeStepData?.previousLabel ?? previousLabel;
    const currentNextLabel = activeStepData?.nextLabel ?? nextLabel;
    const currentSubmitLabel = activeStepData?.submitLabel ?? submitLabel;
    const currentDraftLabel = activeStepData?.draftLabel ?? draftLabel;
    const isFirstStep = activeStep === 0;
    const isLastStep = activeStep === safeSteps.length - 1;
    const isVertical = orientation === "vertical";

    useEffect(() => {
        setActiveStep(clampStep(initialStep, safeSteps.length));
        setErrors({});
    }, [initialStep, safeSteps.length]);

    const goToStep = useCallback(
        (stepIndex) => {
            const nextStep = clampStep(stepIndex, safeSteps.length);
            setActiveStep(nextStep);
            setErrors({});
            onStepChange?.(nextStep, safeSteps[nextStep]);
        },
        [onStepChange, safeSteps]
    );

    const validateStepAt = useCallback(async (stepIndex) => {
        if (!validateOnNext) return true;

        const stepElement = formRef.current?.querySelector(
            `[data-wizard-step-panel="${stepIndex}"]`
        );

        if (!stepElement) return true;

        const nativeErrors = validateStepFields(stepElement);
        let customErrors = {};

        if (onValidateStep) {
            const result = await onValidateStep({
                step: safeSteps[stepIndex],
                stepIndex,
                form: formRef.current,
                stepElement,
                errors: nativeErrors,
            });

            if (result === false) {
                customErrors._step = ["Please complete this step before continuing."];
            } else if (result && typeof result === "object") {
                customErrors = normalizeErrors(result);
            }
        }

        const nextErrors = {
            ...nativeErrors,
            ...customErrors,
        };

        setErrors(nextErrors);

        if (Object.keys(nextErrors).length > 0) {
            focusFirstInvalidField(stepElement, nextErrors);
            return false;
        }

        return true;
    }, [onValidateStep, safeSteps, validateOnNext]);

    const validateCurrentStep = useCallback(() => validateStepAt(activeStep), [activeStep, validateStepAt]);

    const handleNext = useCallback(async () => {
        const isValid = await validateCurrentStep();
        if (!isValid) return;

        goToStep(activeStep + 1);
    }, [activeStep, goToStep, validateCurrentStep]);

    const handlePrevious = useCallback(() => {
        goToStep(activeStep - 1);
    }, [activeStep, goToStep]);

    const handleStepClick = useCallback(
        async (stepIndex) => {
            if (!allowStepClick || stepIndex === activeStep) return;

            // Jumping ahead must not skip a step: stop on the first one still incomplete.
            for (let index = activeStep; index < stepIndex; index++) {
                const isValid = await validateStepAt(index);
                if (isValid) continue;
                if (index !== activeStep) goToStep(index);
                return;
            }

            goToStep(stepIndex);
        },
        [activeStep, allowStepClick, goToStep, validateStepAt]
    );

    const handleSubmit = useCallback(
        async (event) => {
            event?.preventDefault?.();
            event?.stopPropagation?.();

            if (activeStep !== safeSteps.length - 1) {
                return;
            }

            const allStepErrors = validateAllStepFields(formRef.current);

            if (Object.keys(allStepErrors.errors).length > 0) {
                setErrors(allStepErrors.errors);
                goToStep(allStepErrors.firstInvalidStep);
                return;
            }

            const isCustomValid = await validateCurrentStep();
            if (!isCustomValid) return;

            if (onValidateSubmit) {
                const submitValidation = await onValidateSubmit({
                    form: formRef.current,
                    steps: safeSteps,
                });

                const submitErrors = normalizeSubmitValidation(submitValidation);

                if (Object.keys(submitErrors.errors).length > 0) {
                    setErrors(submitErrors.errors);
                    goToStep(submitErrors.firstInvalidStep ?? activeStep);
                    return;
                }
            }

            onSubmit?.(event, {
                form: formRef.current,
                step: activeStepData,
                stepIndex: activeStep,
            });
        },
        [
            activeStep,
            activeStepData,
            goToStep,
            onSubmit,
            onValidateSubmit,
            safeSteps,
            validateCurrentStep,
        ]
    );

    const handleDraft = useCallback(() => {
        onDraft?.({
            form: formRef.current,
            step: activeStepData,
            stepIndex: activeStep,
        });
    }, [activeStep, activeStepData, onDraft]);

    useEffect(() => {
        if (!autoRequiredLabels || !formRef.current) return;

        markRequiredLabels(formRef.current);
    }, [activeStep, autoRequiredLabels, safeSteps]);

    useEffect(() => {
        const stepElement = formRef.current?.querySelector(
            `[data-wizard-step-panel="${activeStep}"]`
        );

        if (!stepElement) return;

        syncInvalidAttributes(stepElement, errors);
    }, [activeStep, errors]);

    if (safeSteps.length === 0) {
        return null;
    }

    return (
        <div
            className={cn(
                "rounded-xl border border-slate-200 bg-white shadow-sm",
                isVertical ? "grid gap-0 lg:grid-cols-[280px_1fr]" : "",
                className
            )}
        >
            {/* Phones: the step counter below says where you are, so the wide step strip is left out. */}
            <WizardSteps
                steps={safeSteps}
                activeStep={activeStep}
                orientation={orientation}
                stepColor={stepColor}
                completedColor={completedColor}
                allowStepClick={allowStepClick && !actionsDisabled}
                onStepClick={handleStepClick}
                className={cn(!isVertical && showStepCounter && "max-sm:hidden", headerClassName)}
            />

            <form
                ref={setFormRef}
                noValidate={noValidate}
                onSubmit={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                }}
                className={cn("min-w-0", formClassName)}
            >
                <div
                    className={cn(
                        "border-t border-slate-100",
                        isVertical && "lg:border-l lg:border-t-0"
                    )}
                >
                    {showStepCounter && (
                        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2">
                            <div className="flex min-w-0 items-start gap-3">
                                {activeStepData?.icon ? (
                                    <span
                                        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm ring-1 ring-slate-200"
                                        style={{ color: activeStepColor }}
                                    >
                                        <DynamicIcon
                                            name={activeStepData.icon}
                                            className="size-4"
                                        />
                                    </span>
                                ) : null}

                                <div className="min-w-0">
                                    <h2 className="text-sm font-semibold text-slate-900 md:text-base">
                                        {activeStepData?.title}
                                    </h2>
                                    {activeStepData?.description ? (
                                        <p className="text-xs leading-5 text-slate-500 md:text-sm">
                                            {activeStepData.description}
                                        </p>
                                    ) : null}
                                </div>
                            </div>

                            <span className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm md:text-sm">
                                Step {activeStep + 1} of {safeSteps.length}
                            </span>
                        </div>
                    )}

                    <div className={cn("p-4 md:p-6", bodyClassName)}>
                        <StepErrors errors={errors} />

                        {safeSteps.map((step, index) => (
                            <section
                                key={step.id ?? step.title ?? index}
                                data-wizard-step-panel={index}
                                hidden={index !== activeStep}
                            >
                                {step.content}
                            </section>
                        ))}
                    </div>

                    {showFooter && (
                        <div
                            className={cn(
                                "flex flex-col-reverse gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:gap-2 max-sm:bg-white max-sm:py-3 max-sm:shadow-[0_-6px_16px_rgba(15,23,42,.06)]",
                                footerClassName
                            )}
                        >
                            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
                                {footerInfo ? <div className="truncate text-xs text-slate-500">{footerInfo}</div> : null}
                                {onCancel ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={onCancel}
                                        title={cancelLabel}
                                    >
                                        {cancelLabel}
                                    </Button>
                                ) : null}
                            </div>

                            {/* Phones: Back, Draft and Next on one line, Next taking the rest of the width. */}
                            <div className="flex items-center gap-2 sm:gap-3 max-sm:[&>button:last-child]:min-w-0 max-sm:[&>button:last-child]:flex-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handlePrevious}
                                    disabled={isFirstStep || actionsDisabled}
                                    title={currentPreviousLabel}
                                >
                                    <ChevronLeft className="size-4" />
                                    {currentPreviousLabel}
                                </Button>
                                {onDraft ? (
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={handleDraft}
                                        disabled={actionsDisabled}
                                        title={currentDraftLabel}
                                    >
                                        {currentDraftLabel}
                                    </Button>
                                ) : null}
                                {isLastStep ? (
                                    <Button
                                        type="button"
                                        onClick={handleSubmit}
                                        disabled={actionsDisabled}
                                        title={currentSubmitLabel}
                                    >
                                        <span className="truncate">{currentSubmitLabel}</span>
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        disabled={actionsDisabled}
                                        onClick={handleNext}
                                        title={currentNextLabel}
                                    >
                                        <span className="truncate">{currentNextLabel}</span>
                                        <ChevronRight className="size-4" />
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </form>
        </div>
    );
}

function WizardSteps({
    steps,
    activeStep,
    orientation,
    stepColor,
    completedColor,
    allowStepClick,
    onStepClick,
    className,
}) {
    const isVertical = orientation === "vertical";

    return (
        <div
            className={cn(
                "bg-white p-2 pb-4",
                isVertical ? "space-y-2" : "overflow-x-auto",
                className
            )}
        >
            <ol
                className={cn(
                    isVertical
                        ? "relative space-y-5"
                        : "grid min-w-[640px] grid-cols-[repeat(var(--wizard-step-count),minmax(0,1fr))] items-start"
                )}
                style={{ "--wizard-step-count": steps.length }}
            >
                {steps.map((step, index) => {
                    const isCompleted = index < activeStep;
                    const isActive = index === activeStep;
                    const statusColor = isCompleted
                        ? (step.completedColor ?? completedColor)
                        : isActive
                          ? (step.color ?? stepColor)
                          : "#E5E7EB";
                    const textColor = isCompleted
                        ? "text-lime-600"
                        : isActive
                          ? "text-sky-500"
                          : "text-slate-400";

                    return (
                        <li
                            key={step.id ?? step.title ?? index}
                            className={cn(
                                "relative",
                                !isVertical && index < steps.length - 1
                                    ? "after:absolute after:left-[calc(50%+24px)] after:right-[calc(-50%+24px)] after:top-5 after:h-1 after:rounded-full after:bg-slate-200"
                                    : "",
                                isCompleted && !isVertical
                                    ? "after:bg-lime-400"
                                    : isActive && !isVertical
                                      ? "after:bg-sky-300"
                                      : "",
                                isVertical && index < steps.length - 1
                                    ? "after:absolute after:left-5 after:top-12 after:h-[calc(100%-8px)] after:w-1 after:rounded-full after:bg-slate-200"
                                    : "",
                                isCompleted && isVertical ? "after:bg-lime-400" : ""
                            )}
                        >
                            <button
                                type="button"
                                disabled={!allowStepClick}
                                onClick={() => onStepClick(index)}
                                className={cn(
                                    "relative z-10 flex w-full gap-3 text-left outline-none transition",
                                    isVertical
                                        ? "items-start"
                                        : "flex-col items-center px-3 text-center",
                                    allowStepClick
                                        ? "cursor-pointer hover:opacity-90 focus-visible:ring-2 focus-visible:ring-sky-300"
                                        : "cursor-default"
                                )}
                                title={step.title}
                            >
                                <span
                                    className="flex size-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm ring-4 ring-white"
                                    style={{ backgroundColor: statusColor }}
                                >
                                    {isCompleted ? (
                                        <Check className="size-5" />
                                    ) : step.icon ? (
                                        <DynamicIcon name={step.icon} className="size-5" />
                                    ) : (
                                        <span className="text-sm font-bold">{index + 1}</span>
                                    )}
                                </span>

                                <span className="block min-w-0">
                                    <span className={cn("block text-sm font-semibold", textColor)}>
                                        {step.title}
                                    </span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

function getStepsFromSections(children) {
    if (!children) return [];

    return Children.toArray(children)
        .filter(isValidElement)
        .map((child, index) => {
            const props = child.props ?? {};
            const title =
                props["data-title"] ?? props["data-label"] ?? props.title ?? `Step ${index + 1}`;

            return {
                id: props.id ?? props["data-step"] ?? child.key ?? `step-${index + 1}`,
                title,
                description: props.description ?? props["data-description"],
                icon: props["data-icon"],
                color: props["data-color"],
                completedColor: props["data-completed-color"],
                previousLabel: props["data-previous-label"],
                nextLabel: props["data-next-label"],
                submitLabel: props["data-submit-label"],
                draftLabel: props["data-draft-label"],
                content: props.children,
            };
        });
}

function StepErrors({ errors }) {
    const messages = Object.values(errors).flat().filter(Boolean);

    if (messages.length === 0) return null;

    return (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <p className="font-semibold">Please fix the following fields:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
                {messages.map((message, index) => (
                    <li key={`${message}-${index}`}>{message}</li>
                ))}
            </ul>
        </div>
    );
}

function validateStepFields(stepElement) {
    const errors = {};
    const handledGroups = new Set();
    const fields = stepElement.querySelectorAll("input, select, textarea");

    fields.forEach((field) => {
        if (!field.name || field.disabled) return;

        const name = field.name;
        const type = field.type;
        const isGroupedField = type === "checkbox" || type === "radio";

        if (isGroupedField && handledGroups.has(name)) return;
        if (isGroupedField) handledGroups.add(name);

        const message = getFieldError(field, stepElement);

        if (message) {
            errors[name] = [message];
        }
    });

    return errors;
}

function validateAllStepFields(form) {
    const panels = form?.querySelectorAll("[data-wizard-step-panel]");
    const errors = {};
    let firstInvalidStep = 0;

    panels?.forEach((panel) => {
        const stepErrors = validateStepFields(panel);

        if (Object.keys(stepErrors).length === 0) return;

        if (Object.keys(errors).length === 0) {
            firstInvalidStep = Number(panel.dataset.wizardStepPanel) || 0;
        }

        Object.assign(errors, stepErrors);
    });

    return { errors, firstInvalidStep };
}

function getFieldError(field, stepElement) {
    const name = field.name;
    const type = field.type;
    const customError = field.dataset.error;
    const label = getFieldLabel(field, stepElement);
    const fieldName = label || prettyName(name);

    if (field.required) {
        const isEmpty =
            (type === "checkbox" &&
                !stepElement.querySelector(`input[name="${cssValue(name)}"]:checked`)) ||
            (type === "radio" &&
                !stepElement.querySelector(`input[name="${cssValue(name)}"]:checked`)) ||
            (type === "file" && field.files.length === 0) ||
            (type === "select-multiple" && field.selectedOptions.length === 0) ||
            (type === "select-one" && !field.value) ||
            (!["checkbox", "radio", "file", "select-one", "select-multiple"].includes(type) &&
                String(field.value ?? "").trim() === "");

        if (isEmpty) return customError || `${fieldName} is required`;
    }

    if (field.value && !field.checkValidity()) {
        return customError || field.validationMessage || `${fieldName} is invalid`;
    }

    return "";
}

function markRequiredLabels(root) {
    const fields = root.querySelectorAll("input[required], select[required], textarea[required]");

    fields.forEach((field) => {
        const label = findFieldLabel(field, root);
        if (
            !label ||
            label.querySelector("[data-wizard-required-marker]") ||
            label.textContent.includes("*")
        ) {
            return;
        }

        const marker = document.createElement("span");
        marker.dataset.wizardRequiredMarker = "true";
        marker.className = "ml-1 text-red-500";
        marker.setAttribute("aria-hidden", "true");
        marker.textContent = "*";

        label.appendChild(marker);
    });
}

function findFieldLabel(field, root) {
    if (field.id) {
        const label = root.querySelector(`label[for="${cssValue(field.id)}"]`);
        if (label) return label;
    }

    const wrappingLabel = field.closest("label");
    if (wrappingLabel) return wrappingLabel;

    const wrapper = field.closest(
        "[data-field], [data-form-field], .form-group, .mb-3, .mb-4, .w-full"
    );

    return wrapper?.querySelector("label") ?? null;
}

function getFieldLabel(field, root) {
    const label = findFieldLabel(field, root);

    return label?.textContent?.replace("*", "").trim();
}

function syncInvalidAttributes(stepElement, errors) {
    const fields = stepElement.querySelectorAll("input, select, textarea");

    fields.forEach((field) => {
        if (!field.name) return;

        if (errors[field.name]) {
            field.setAttribute("aria-invalid", "true");
        } else {
            field.removeAttribute("aria-invalid");
        }
    });
}

function focusFirstInvalidField(stepElement, errors) {
    const firstErrorName = Object.keys(errors)[0];
    if (!firstErrorName || firstErrorName === "_step") return;

    const field = stepElement.querySelector(`[name="${cssValue(firstErrorName)}"]`);
    field?.focus?.();
}

function normalizeErrors(errors) {
    return Object.entries(errors).reduce((carry, [key, value]) => {
        carry[key] = Array.isArray(value) ? value : [value];
        return carry;
    }, {});
}

function normalizeSubmitValidation(validation) {
    if (!validation) {
        return { errors: {}, firstInvalidStep: 0 };
    }

    if (validation === false) {
        return {
            errors: { _step: ["Please complete the form before submitting."] },
            firstInvalidStep: 0,
        };
    }

    if (validation.errors) {
        return {
            errors: normalizeErrors(validation.errors),
            firstInvalidStep: validation.firstInvalidStep ?? 0,
        };
    }

    return {
        errors: normalizeErrors(validation),
        firstInvalidStep: 0,
    };
}

function clampStep(step, length) {
    if (length <= 0) return 0;
    return Math.min(Math.max(Number(step) || 0, 0), length - 1);
}

function cssValue(value) {
    return window.CSS?.escape ? window.CSS.escape(value) : String(value).replace(/"/g, '\\"');
}

function prettyName(name) {
    return name.replace(/[_-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default WizardForm;
export { WizardForm };
