package proof

var event string

func Write(cur realm, value string) { event = value }
func Read() string { return event }
