import { buildInnertubeHeaders, buildInnertubeBody } from './request';
import { getPageCfgData, getInnertubeApiKey } from './core';

import { GlobalStore } from '../common';

const DEFAULT_COOLDOWN_SEC = 10;
// Time of the last reply YouTube accepted (or rate-limited). Failed attempts do not start the wait.
let lastReplyTimestamp = 0;

function getCooldownMs(): number {
    const sec = (GlobalStore as any).inlineReplyCooldownSec;
    return (typeof sec === 'number' && sec >= 0 ? sec : DEFAULT_COOLDOWN_SEC) * 1000;
}

export interface ReplyResult {
    success: boolean;
    error?: string;
    rateLimited?: boolean;
    responseData?: any;
}

export function canSendReply(): { allowed: boolean; waitMs: number } {
    const now = Date.now();
    const elapsed = now - lastReplyTimestamp;
    const cooldownMs = getCooldownMs();
    if (elapsed < cooldownMs) {
        return { allowed: false, waitMs: cooldownMs - elapsed };
    }
    return { allowed: true, waitMs: 0 };
}

export async function sendCommentReply(params: {
    createReplyParams: string;
    commentText: string;
    globalContext: Window & typeof globalThis;
    signal?: AbortSignal;
}): Promise<ReplyResult> {
    const { createReplyParams, commentText, globalContext, signal } = params;

    const rateCheck = canSendReply();
    if (!rateCheck.allowed) {
        return {
            success: false,
            error: `Please wait ${Math.ceil(rateCheck.waitMs / 1000)}s`,
            rateLimited: true
        };
    }

    try {
        const ytcfgData = await getPageCfgData(globalContext, signal);
        const apiKey = getInnertubeApiKey(globalContext);

        const headers = buildInnertubeHeaders(ytcfgData, {}, globalContext, { disableAuth: false });
        const body = buildInnertubeBody({
            ytcfgData,
            extra: { commentText, createReplyParams }
        });

        const url = `https://www.youtube.com/youtubei/v1/comment/create_comment_reply?prettyPrint=false${apiKey ? `&key=${apiKey}` : ''}`;

        const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            credentials: 'include',
            mode: 'cors',
            signal
        });

        if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
                return { success: false, error: 'Authentication failed. Please sign in to YouTube.' };
            }
            if (response.status === 429) {
                lastReplyTimestamp = Date.now();
                return { success: false, error: 'Rate limited by YouTube. Please wait.', rateLimited: true };
            }
            if (response.status === 400) {
                return {
                    success: false,
                    error: 'YouTube rejected the reply (replies may be turned off for this comment or video).'
                };
            }
            return { success: false, error: `Request failed (${response.status})` };
        }

        const data = await response.json();
        const status = data?.actionResult?.status;

        if (status === 'STATUS_SUCCEEDED') {
            lastReplyTimestamp = Date.now();
            return { success: true, responseData: data };
        }

        return { success: false, error: `Unexpected status: ${status || 'unknown'}` };
    } catch (e) {
        if ((e as Error).name === 'AbortError') {
            return { success: false, error: 'Request cancelled' };
        }
        console.error('[YCS] Reply error:', e);
        return { success: false, error: 'Network error' };
    }
}
