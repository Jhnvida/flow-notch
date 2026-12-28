import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { playFocusChime } from "../utils/sound";

export type AgentActivityState = "thinking" | "working" | "waiting" | "done";

export interface AgentStep {
    label: string;
    timestampMs: number;
}

export interface AgentSession {
    id: string;
    agent: string;
    project: string;
    state: AgentActivityState;
    detail: string;
    startedAtMs: number;
    updatedAtMs: number;
    recentSteps: AgentStep[];
}

export interface AgentStatePayload {
    sessions: AgentSession[];
}

export interface AgentAlert {
    id: number;
    agent: string;
    kind: "done" | "waiting";
    detail: string;
}

interface AgentStore {
    sessions: AgentSession[];
    alert: AgentAlert | null;

    applyState: (payload: AgentStatePayload) => void;
    clearAlert: () => void;
    clearSessions: () => Promise<void>;
}

export const useAgentStore = create<AgentStore>((set, get) => ({
    sessions: [],
    alert: null,

    applyState: (payload) => {
        const prevMap = new Map(get().sessions.map((s) => [s.id, s]));
        let nextAlert: AgentAlert | null = get().alert;

        for (const sess of payload.sessions) {
            const prev = prevMap.get(sess.id);
            const wasActive = prev && (prev.state === "thinking" || prev.state === "working");
            if (wasActive && (sess.state === "done" || sess.state === "waiting")) {
                playFocusChime("focus-done");
                nextAlert = {
                    id: Date.now(),
                    agent: sess.agent,
                    kind: sess.state,
                    detail: sess.state === "waiting" ? `${sess.agent} aguarda aprovação` : `${sess.agent} concluiu`,
                };
                break;
            }
        }

        set({
            sessions: payload.sessions,
            alert: nextAlert,
        });
    },

    clearAlert: () => set({ alert: null }),

    clearSessions: async () => {
        set({ sessions: [], alert: null });
        await invoke("agent_clear_sessions").catch(() => {});
    },
}));
