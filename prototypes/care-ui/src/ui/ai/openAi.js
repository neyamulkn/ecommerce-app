// Open the portal's AI panel from anywhere (header ✨, a patient page, the Rx pad …).
// ctx = { topic?: 'health' | 'medicine' | …, patientId?, ask?: 'first message to send' }.
// No ctx → the panel's home ("কী নিয়ে কথা বলবেন?" + আগের আলাপ). Not stored: closing the app closes it.
export const AI_EVENT = 'nk-ai-open';
export const openAi = (ctx = {}) => window.dispatchEvent(new CustomEvent(AI_EVENT, { detail: ctx }));
