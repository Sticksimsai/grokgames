#!/bin/sh
# Chrome for filming game clips: last in line for the processor, so visitors and builds never wait for it.
exec nice -n 15 "$REEL_CHROME" "$@"
