/**
 * Builds the `createReplyParams` token for Innertube `comment/create_comment_reply` locally.
 *
 * The token YouTube ships in authenticated comment responses is a plain protobuf with no
 * timestamp, session or signature. Observed layout (verified byte-for-byte against 40 live
 * tokens, top-level and reply-level, on two videos):
 *
 *   2:  videoId
 *   4:  thread root comment id (the part before the dot)
 *   5:  { 1: 0 }
 *   10: 7
 *   14: full reply id "<root>.<reply>"      (reply-level comments only)
 *   27: 0, 29: 0, 43: "", 44: "", 45: 1, 53: 0
 *
 * Because it is derived only from the two ids, it never expires and does not require
 * loading comments with an Authorization header. Only the reply POST itself needs login.
 */

const TAIL_AFTER_FIELD_10 = [0x2a, 0x02, 0x08, 0x00, 0x50, 0x07];
const TAIL_END = [0xd8, 0x01, 0x00, 0xe8, 0x01, 0x00, 0xda, 0x02, 0x00, 0xe2, 0x02, 0x00, 0xe8, 0x02, 0x01, 0xa8, 0x03, 0x00];

function lengthDelimited(tag: number, value: string): number[] {
    const bytes = Array.from(new TextEncoder().encode(value));
    if (bytes.length > 127) throw new Error('id too long');
    return [tag, bytes.length, ...bytes];
}

export function buildCreateReplyParams(videoId: string, commentId: string): string | undefined {
    if (!videoId || !commentId) return undefined;
    if (!/^[\w-]{11}$/.test(videoId)) return undefined;
    if (!/^[\w-]+(\.[\w-]+)?$/.test(commentId)) return undefined;

    const dot = commentId.indexOf('.');
    const rootId = dot >= 0 ? commentId.slice(0, dot) : commentId;

    const bytes = [
        ...lengthDelimited(0x12, videoId),
        ...lengthDelimited(0x22, rootId),
        ...TAIL_AFTER_FIELD_10,
        ...(dot >= 0 ? lengthDelimited(0x72, commentId) : []),
        ...TAIL_END
    ];

    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return encodeURIComponent(btoa(binary));
}
