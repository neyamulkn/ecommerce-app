import { FileText, Loader2, MessageCircle, Paperclip, Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import api from "@customerPortal/api/axios";
import { announceNotificationsChanged } from "@customerPortal/services/customerNotificationService";

const time = (value) => (value ? new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const size = (bytes) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const errorOf = (error, fallback) => {
    const errors = error?.response?.data?.errors;
    return (errors ? Object.values(errors).flat()[0] : error?.response?.data?.message) || fallback;
};

/**
 * The conversation with our team about one order, on its page: messages as a chat, files either way, and a box to
 * write. Kept as a support ticket behind the scenes. Shows nothing when support tickets are switched off.
 */
export default function OrderMessages({ orderId, reference }) {
    const [thread, setThread] = useState(null);
    const [unavailable, setUnavailable] = useState(false);
    const [text, setText] = useState("");
    const [files, setFiles] = useState([]);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const fileInput = useRef(null);
    const list = useRef(null);

    const load = useCallback(() => api.get(`/order-messages/${orderId}`)
        .then(({ data }) => {
            setThread(data.data);
            // Loading the thread marked its notifications read.
            announceNotificationsChanged();
        })
        .catch((failure) => (failure.response?.status === 404 ? setUnavailable(true) : setError("Messages could not be loaded."))), [orderId]);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (list.current) list.current.scrollTop = list.current.scrollHeight;
    }, [thread]);

    const send = async (event) => {
        event?.preventDefault();
        if (!text.trim() && !files.length) return;
        setSending(true);
        setError("");
        const form = new FormData();
        if (text.trim()) form.append("message", text.trim());
        files.forEach((file) => form.append("attachments[]", file));
        try {
            const { data } = await api.post(`/order-messages/${orderId}`, form, { headers: { "Content-Type": "multipart/form-data" } });
            setThread(data.data);
            setText("");
            setFiles([]);
            setNotice(data.message || "Message sent.");
            setTimeout(() => setNotice(""), 6000);
        } catch (failure) {
            setError(errorOf(failure, "Your message could not be sent. Please try again."));
        } finally {
            setSending(false);
        }
    };

    const download = async (file) => {
        const response = await api.get(`/order-messages/${orderId}/attachments/${file.id}`, { responseType: "blob" });
        const url = URL.createObjectURL(response.data);
        Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    };

    if (unavailable) return null;

    return (
        <section id="messages" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <h3 className="flex items-center gap-2 font-bold text-slate-900"><MessageCircle size={18} className="text-slate-500" /> Messages</h3>
                {thread?.ticket ? <span className="text-xs text-slate-400">Ticket {thread.ticket.number}</span> : null}
            </div>

            <div ref={list} className="max-h-[420px] space-y-3 overflow-y-auto bg-slate-50/60 px-4 py-4 sm:px-5">
                {!thread ? (
                    <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
                ) : thread.messages.length ? thread.messages.map((message) => {
                    const mine = message.from === "customer";
                    return (
                        <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${mine ? "rounded-br-md bg-blue-600 text-white" : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200"}`}>
                                <p className={`mb-0.5 text-[11px] font-semibold ${mine ? "text-blue-100" : "text-slate-500"}`}>{mine ? "You" : message.author}</p>
                                {message.body ? <p className="whitespace-pre-line break-words">{message.body}</p> : null}
                                {message.attachments.length ? (
                                    <div className="mt-2 space-y-1">
                                        {message.attachments.map((file) => (
                                            <button key={file.id} type="button" onClick={() => download(file)} className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs ${mine ? "bg-white/15 hover:bg-white/25" : "bg-slate-100 hover:bg-slate-200"}`}>
                                                <FileText size={14} className="shrink-0" /><span className="min-w-0 flex-1 truncate">{file.name}</span><span className="opacity-70">{size(file.size)}</span>
                                            </button>
                                        ))}
                                    </div>
                                ) : null}
                                <p className={`mt-1 text-right text-[10px] ${mine ? "text-blue-100" : "text-slate-400"}`}>{time(message.at)}</p>
                            </div>
                        </div>
                    );
                }) : (
                    <div className="py-6 text-center text-sm text-slate-500">
                        <MessageCircle size={28} className="mx-auto mb-2 text-slate-300" />
                        Questions about this order? Write to us here{reference ? ` and we will see it with ${reference}` : ""}.
                    </div>
                )}
            </div>

            <form onSubmit={send} className="border-t border-slate-100 p-3 sm:p-4">
                {files.length ? (
                    <div className="mb-2 flex flex-wrap gap-2">
                        {files.map((file, index) => (
                            <span key={`${file.name}-${index}`} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-3 pr-1.5 text-xs text-slate-700">
                                {file.name}
                                <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, at) => at !== index))} className="rounded-full p-0.5 hover:bg-slate-200"><X size={12} /></button>
                            </span>
                        ))}
                    </div>
                ) : null}
                <div className="flex items-end gap-2">
                    <input ref={fileInput} type="file" multiple className="hidden" onChange={(event) => { setFiles([...files, ...event.target.files].slice(0, 5)); event.target.value = ""; }} />
                    <button type="button" aria-label="Attach files" onClick={() => fileInput.current?.click()} className="rounded-xl p-2.5 text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-800"><Paperclip size={18} /></button>
                    <textarea
                        rows={1}
                        maxLength={10000}
                        value={text}
                        placeholder="Write a message…"
                        onChange={(event) => setText(event.target.value)}
                        onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) send(event); }}
                        className="max-h-40 min-h-[42px] flex-1 resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                    />
                    <button type="submit" disabled={sending || (!text.trim() && !files.length)} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50">
                        {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Send
                    </button>
                </div>
                {error ? <p className="mt-2 text-xs font-medium text-red-600">{error}</p> : null}
                {notice ? <p className="mt-2 text-xs font-medium text-green-700">{notice}</p> : null}
                <p className="mt-2 text-[11px] text-slate-400">We reply here and by email. Ctrl + Enter sends.</p>
            </form>
        </section>
    );
}
