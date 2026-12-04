import { strict as assert } from 'node:assert';
import test from 'node:test';

import { buildCreateReplyParams } from '../src/source/utils/innertube/replyParams';

// Tokens captured verbatim from an authenticated YouTube /next response (video jNQXAC9IVRw).
const LIVE_TOP_LEVEL = [
    {
        commentId: 'Ugxksn8ii0Dv-hvFLJd4AaABAg',
        token: 'EgtqTlFYQUM5SVZSdyIaVWd4a3NuOGlpMER2LWh2RkxKZDRBYUFCQWcqAggAUAfYAQDoAQDaAgDiAgDoAgGoAwA%3D'
    },
    {
        commentId: 'UgxBZKMFULrdIVk1nWt4AaABAg',
        token: 'EgtqTlFYQUM5SVZSdyIaVWd4QlpLTUZVTHJkSVZrMW5XdDRBYUFCQWcqAggAUAfYAQDoAQDaAgDiAgDoAgGoAwA%3D'
    },
    {
        commentId: 'UgwozpDsyCodB_CJSeB4AaABAg',
        token: 'EgtqTlFYQUM5SVZSdyIaVWd3b3pwRHN5Q29kQl9DSlNlQjRBYUFCQWcqAggAUAfYAQDoAQDaAgDiAgDoAgGoAwA%3D'
    }
];

for (const { commentId, token } of LIVE_TOP_LEVEL) {
    test(`buildCreateReplyParams reproduces live top-level token for ${commentId}`, () => {
        assert.equal(buildCreateReplyParams('jNQXAC9IVRw', commentId), token);
    });
}

function decode(token: string): string {
    return Buffer.from(decodeURIComponent(token), 'base64').toString('latin1');
}

test('reply-level token carries the root id in field 4 and the full id in field 14', () => {
    const fullId = 'UgwNw_b_TqOv9_U1eKZ4AaABAg.AdvmxGC1RL1Advrb1b9GKB';
    const bin = decode(buildCreateReplyParams('dQw4w9WgXcQ', fullId)!);
    // field 2 (videoId)
    assert.equal(bin.slice(0, 13), '\x12\x0bdQw4w9WgXcQ');
    // field 4 (root id only)
    assert.equal(bin.slice(13, 15), '\x22\x1a');
    assert.equal(bin.slice(15, 41), 'UgwNw_b_TqOv9_U1eKZ4AaABAg');
    // fields 5 and 10, then field 14 with the full reply id
    assert.equal(bin.slice(41, 47), '\x2a\x02\x08\x00\x50\x07');
    assert.equal(bin.slice(47, 49), '\x72' + String.fromCharCode(fullId.length));
    assert.equal(bin.slice(49, 49 + fullId.length), fullId);
});

test('buildCreateReplyParams rejects missing or malformed ids', () => {
    assert.equal(buildCreateReplyParams('', 'UgwozpDsyCodB_CJSeB4AaABAg'), undefined);
    assert.equal(buildCreateReplyParams('jNQXAC9IVRw', ''), undefined);
    assert.equal(buildCreateReplyParams('too-short','UgwozpDsyCodB_CJSeB4AaABAg'), undefined);
    assert.equal(buildCreateReplyParams('jNQXAC9IVRw', 'bad id with spaces'), undefined);
});
