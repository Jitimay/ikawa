package ledger

import "testing"

const testEvent = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const testRecord = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const testDigest = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const testCorrection = "dddddddddddddddddddddddddddddddd"

func TestAppendHistory(t *testing.T) {
	appendEvent(testEvent, testRecord, "", "issue", testDigest)
	appendEvent(testCorrection, testRecord, testEvent, "correct", testDigest)
	appendEvent(testEvent, testRecord, "", "issue", testDigest)
	if Read(testEvent) != testDigest+"|"+testRecord+"||issue" || Read(testCorrection) != testDigest+"|"+testRecord+"|"+testEvent+"|correct" {
		t.Fatal("unexpected history")
	}
}

func expectPanic(t *testing.T, f func()) {
	defer func() {
		if recover() == nil {
			t.Fatal("expected panic")
		}
	}()
	f()
}

func TestRejectDuplicateConflict(t *testing.T) {
	appendEvent(testEvent, testRecord, "", "issue", testDigest)
	expectPanic(t, func() { appendEvent(testEvent, testRecord, "", "lot", testDigest) })
}

func TestRejectCorrectionWithoutReceipt(t *testing.T) {
	expectPanic(t, func() { appendEvent(testEvent, "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", "", "correct", testDigest) })
}
