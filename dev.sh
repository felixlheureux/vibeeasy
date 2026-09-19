#!/usr/bin/env bash
set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

LOG_DIR=".dev-logs"
mkdir -p "$LOG_DIR"

API_LOG="$LOG_DIR/api.log"
WORKER_LOG="$LOG_DIR/worker.log"
MCP_LOG="$LOG_DIR/mcp.log"
WEB_LOG="$LOG_DIR/dashboard.log"
DB_LOG="$LOG_DIR/postgres.log"

# Clean previous session logs
> "$API_LOG"
> "$WORKER_LOG"
> "$MCP_LOG"
> "$WEB_LOG"
> "$DB_LOG"

# Initial log visibility toggles
SHOW_API=1
SHOW_WORKER=1
SHOW_WEB=0
SHOW_MCP=0
SHOW_DB=0

# PIDs
PID_API=""
PID_WORKER=""
PID_MCP=""
PID_WEB=""
PID_DB_LOG=""
PID_TAILER=""

cleanup() {
    echo ""
    echo "Shutting down all processes..."
    
    # Kill tailer
    if [ -n "$PID_TAILER" ] && kill -0 "$PID_TAILER" 2>/dev/null; then
        kill "$PID_TAILER" 2>/dev/null || true
    fi

    # Kill Go processes
    if [ -n "$PID_API" ] && kill -0 "$PID_API" 2>/dev/null; then
        kill "$PID_API" 2>/dev/null || true
    fi
    if [ -n "$PID_WORKER" ] && kill -0 "$PID_WORKER" 2>/dev/null; then
        kill "$PID_WORKER" 2>/dev/null || true
    fi
    if [ -n "$PID_MCP" ] && kill -0 "$PID_MCP" 2>/dev/null; then
        kill "$PID_MCP" 2>/dev/null || true
    fi
    if [ -n "$PID_WEB" ] && kill -0 "$PID_WEB" 2>/dev/null; then
        kill "$PID_WEB" 2>/dev/null || true
    fi
    if [ -n "$PID_DB_LOG" ] && kill -0 "$PID_DB_LOG" 2>/dev/null; then
        kill "$PID_DB_LOG" 2>/dev/null || true
    fi

    # Reset terminal
    stty echo 2>/dev/null || true
    tput cnorm 2>/dev/null || true
    echo "All processes stopped cleanly."
    exit 0
}

trap cleanup EXIT INT TERM

# Ensure .env exists
if [ ! -f .env ]; then
    echo "Creating .env from .env.example..."
    cp .env.example .env
fi

# Ensure PostgreSQL is running
echo "Starting PostgreSQL via docker compose..."
docker compose -f docker/docker-compose.yml up -d postgres >/dev/null 2>&1

echo "Running schema migrations..."
go run ./cmd/migrate up

# Tail postgres logs into DB_LOG
docker compose -f docker/docker-compose.yml logs -f --tail=10 postgres > "$DB_LOG" 2>&1 &
PID_DB_LOG=$!

start_api() {
    if [ -n "$PID_API" ] && kill -0 "$PID_API" 2>/dev/null; then
        kill "$PID_API" 2>/dev/null || true
    fi
    go run ./cmd/api >> "$API_LOG" 2>&1 &
    PID_API=$!
}

start_worker() {
    if [ -n "$PID_WORKER" ] && kill -0 "$PID_WORKER" 2>/dev/null; then
        kill "$PID_WORKER" 2>/dev/null || true
    fi
    go run ./cmd/worker >> "$WORKER_LOG" 2>&1 &
    PID_WORKER=$!
}

start_mcp() {
    if [ -n "$PID_MCP" ] && kill -0 "$PID_MCP" 2>/dev/null; then
        kill "$PID_MCP" 2>/dev/null || true
    fi
    tail -f /dev/null | go run ./cmd/mcp >> "$MCP_LOG" 2>&1 &
    PID_MCP=$!
}

start_web() {
    if [ -d "apps/dashboard" ] && [ -f "apps/dashboard/package.json" ]; then
        if [ -n "$PID_WEB" ] && kill -0 "$PID_WEB" 2>/dev/null; then
            kill "$PID_WEB" 2>/dev/null || true
        fi
        pnpm --dir apps/dashboard dev >> "$WEB_LOG" 2>&1 &
        PID_WEB=$!
    else
        echo "[dashboard] not installed or directory not present" >> "$WEB_LOG"
    fi
}

start_all_processes() {
    start_api
    start_worker
    start_mcp
    start_web
}

print_header() {
    clear
    echo -e "\033[1;35mVibeEasy dev\033[0m"
    echo ""
    echo -e "  \033[32m●\033[0m API        :8080"
    echo -e "  \033[32m●\033[0m Worker     running"
    if [ -d "apps/dashboard" ]; then
        echo -e "  \033[32m●\033[0m Dashboard  :5173"
    else
        echo -e "  \033[33m○\033[0m Dashboard  (not initialized)"
    fi
    echo -e "  \033[32m●\033[0m MCP        stdio"
    echo -e "  \033[32m●\033[0m PostgreSQL :5432"
    echo ""
    
    # Active streams indicator
    local showing=()
    [ $SHOW_API -eq 1 ] && showing+=("API")
    [ $SHOW_WORKER -eq 1 ] && showing+=("Worker")
    [ $SHOW_WEB -eq 1 ] && showing+=("Dashboard")
    [ $SHOW_MCP -eq 1 ] && showing+=("MCP")
    [ $SHOW_DB -eq 1 ] && showing+=("DB")
    
    if [ ${#showing[@]} -eq 0 ]; then
        echo -e "\033[33mShowing: None (logs muted)\033[0m"
    else
        echo -e "\033[1;36mShowing: $(IFS='+'; echo "${showing[*]}")\033[0m"
    fi
    echo "------------------------------------------------------------"
}

print_footer() {
    echo ""
    echo "------------------------------------------------------------"
    local b1="[1 API]"
    local b2="[2 Worker]"
    local b3="[3 Web]"
    local b4="[4 MCP]"
    local b5="[5 DB]"
    [ $SHOW_API -eq 1 ] && b1="\033[1;32m$b1\033[0m" || b1="\033[2m$b1\033[0m"
    [ $SHOW_WORKER -eq 1 ] && b2="\033[1;32m$b2\033[0m" || b2="\033[2m$b2\033[0m"
    [ $SHOW_WEB -eq 1 ] && b3="\033[1;32m$b3\033[0m" || b3="\033[2m$b3\033[0m"
    [ $SHOW_MCP -eq 1 ] && b4="\033[1;32m$b4\033[0m" || b4="\033[2m$b4\033[0m"
    [ $SHOW_DB -eq 1 ] && b5="\033[1;32m$b5\033[0m" || b5="\033[2m$b5\033[0m"
    
    echo -e "$b1  $b2  $b3  $b4  $b5"
    echo -e "[a All]  [c Clear]  [r Restart]  [R Restart All]  [q Quit]  [h Help]"
}

update_tailer() {
    if [ -n "$PID_TAILER" ] && kill -0 "$PID_TAILER" 2>/dev/null; then
        kill "$PID_TAILER" 2>/dev/null || true
    fi

    local cmds=()
    [ $SHOW_API -eq 1 ] && cmds+=("tail -n 20 -f '$API_LOG' | sed -e 's/^/\x1b[36m[api]\x1b[0m /'")
    [ $SHOW_WORKER -eq 1 ] && cmds+=("tail -n 20 -f '$WORKER_LOG' | sed -e 's/^/\x1b[35m[worker]\x1b[0m /'")
    [ $SHOW_WEB -eq 1 ] && cmds+=("tail -n 20 -f '$WEB_LOG' | sed -e 's/^/\x1b[34m[web]\x1b[0m /'")
    [ $SHOW_MCP -eq 1 ] && cmds+=("tail -n 20 -f '$MCP_LOG' | sed -e 's/^/\x1b[33m[mcp]\x1b[0m /'")
    [ $SHOW_DB -eq 1 ] && cmds+=("tail -n 20 -f '$DB_LOG' | sed -e 's/^/\x1b[32m[db]\x1b[0m /'")

    if [ ${#cmds[@]} -gt 0 ]; then
        (
            for cmd in "${cmds[@]}"; do
                eval "$cmd" &
            done
            wait
        ) &
        PID_TAILER=$!
    fi
}

refresh_view() {
    print_header
    update_tailer
}

show_help() {
    echo ""
    echo -e "\033[1mKeymap Controls:\033[0m"
    echo "  1  Toggle API service logs"
    echo "  2  Toggle Worker service logs"
    echo "  3  Toggle Dashboard logs"
    echo "  4  Toggle MCP stdio logs"
    echo "  5  Toggle PostgreSQL logs"
    echo "  a  Toggle all logs"
    echo "  c  Clear screen"
    echo "  r  Restart single process (prompt for 1-4)"
    echo "  R  Restart all Go processes (API + Worker + MCP)"
    echo "  q  Quit all processes cleanly"
    echo "  h  Show this help message"
    echo ""
}

# Start background processes
start_all_processes

# Initial render
refresh_view

# Interactive command loop
while true; do
    read -rsn1 key || true
    case "$key" in
        1)
            SHOW_API=$(( 1 - SHOW_API ))
            refresh_view
            ;;
        2)
            SHOW_WORKER=$(( 1 - SHOW_WORKER ))
            refresh_view
            ;;
        3)
            SHOW_WEB=$(( 1 - SHOW_WEB ))
            refresh_view
            ;;
        4)
            SHOW_MCP=$(( 1 - SHOW_MCP ))
            refresh_view
            ;;
        5)
            SHOW_DB=$(( 1 - SHOW_DB ))
            refresh_view
            ;;
        a)
            if [ $SHOW_API -eq 1 ] && [ $SHOW_WORKER -eq 1 ] && [ $SHOW_WEB -eq 1 ] && [ $SHOW_MCP -eq 1 ] && [ $SHOW_DB -eq 1 ]; then
                SHOW_API=0; SHOW_WORKER=0; SHOW_WEB=0; SHOW_MCP=0; SHOW_DB=0
            else
                SHOW_API=1; SHOW_WORKER=1; SHOW_WEB=1; SHOW_MCP=1; SHOW_DB=1
            fi
            refresh_view
            ;;
        c)
            refresh_view
            ;;
        r)
            echo ""
            echo "Which process to restart? [1] API [2] Worker [3] MCP [4] Web: "
            read -rsn1 rkey || true
            case "$rkey" in
                1) echo "Restarting API..."; start_api; refresh_view ;;
                2) echo "Restarting Worker..."; start_worker; refresh_view ;;
                3) echo "Restarting MCP..."; start_mcp; refresh_view ;;
                4) echo "Restarting Web..."; start_web; refresh_view ;;
                *) echo "Invalid choice." ;;
            esac
            ;;
        R)
            echo "Restarting all Go processes..."
            start_api
            start_worker
            start_mcp
            refresh_view
            ;;
        h)
            show_help
            ;;
        q)
            cleanup
            ;;
    esac
done
