#!/bin/bash

# ============================================================================
# Run All CI Tests Locally
# ============================================================================
# This script runs all the tests defined in .gitlab/ci/ locally
# It mirrors the GitLab CI pipeline behavior for local development
#
# IMPORTANT: Run this script before pushing to avoid CI failures!
#
# Usage: 
#   ./scripts/run-all-ci-tests.sh                    # Run all services
#   ./scripts/run-all-ci-tests.sh account cart       # Run specific services
#   ./scripts/run-all-ci-tests.sh --list             # List available services
# ============================================================================

set -e  # Exit on error

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# Counters
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# Track which tests failed
declare -a FAILED_TEST_NAMES

# Define all available services
ALL_SERVICES=("account" "cart" "inventory" "notification" "orchestrator" "order" "payment")

# Parse command line arguments
SERVICES_TO_TEST=()

if [ "$1" == "--list" ] || [ "$1" == "-l" ]; then
    echo "Available services:"
    for service in "${ALL_SERVICES[@]}"; do
        echo "  - $service"
    done
    echo ""
    echo "Usage examples:"
    echo "  ./scripts/run-all-ci-tests.sh                    # Run all services"
    echo "  ./scripts/run-all-ci-tests.sh account cart       # Run specific services"
    echo "  ./scripts/run-all-ci-tests.sh --list             # Show this help"
    exit 0
fi

# If no arguments, test all services
if [ $# -eq 0 ]; then
    SERVICES_TO_TEST=("${ALL_SERVICES[@]}")
else
    # Validate provided services
    for arg in "$@"; do
        # Normalize service name (remove -service suffix if provided)
        service_name=$(echo "$arg" | sed 's/-service$//')
        
        # Check if service is valid
        if [[ " ${ALL_SERVICES[@]} " =~ " ${service_name} " ]]; then
            SERVICES_TO_TEST+=("$service_name")
        else
            echo -e "${RED}Error: Unknown service '$arg'${NC}"
            echo "Available services: ${ALL_SERVICES[*]}"
            echo "Run './scripts/run-all-ci-tests.sh --list' for more info"
            exit 1
        fi
    done
fi

# ============================================================================
# CLEANUP FUNCTION
# ============================================================================
cleanup_docker() {
    local service_dir=$1
    if [ -f "$service_dir/ci/compose.test.yaml" ]; then
        (cd "$service_dir" && docker compose -f ci/compose.test.yaml down -v --remove-orphans 2>/dev/null || true)
    fi
}

# Trap to ensure cleanup on script exit
trap 'echo -e "\n${YELLOW}Interrupted! Cleaning up Docker resources...${NC}"; cleanup_all_docker' INT TERM

cleanup_all_docker() {
    echo -e "${YELLOW}Performing cleanup...${NC}"
    for service in "${ALL_SERVICES[@]}"; do
        cleanup_docker "${service}-service"
    done
}

# ============================================================================
# INTRODUCTION MESSAGE
# ============================================================================
echo ""
echo -e "${CYAN}${BOLD}╔═══════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}${BOLD}║                                                                   ║${NC}"
echo -e "${CYAN}${BOLD}║            🧪 Running All CI Tests Locally 🧪                     ║${NC}"
echo -e "${CYAN}${BOLD}║                                                                   ║${NC}"
echo -e "${CYAN}${BOLD}║   This script runs the same tests that GitLab CI will run.       ║${NC}"
echo -e "${CYAN}${BOLD}║   Always run this BEFORE pushing to catch issues early!          ║${NC}"
echo -e "${CYAN}${BOLD}║                                                                   ║${NC}"
echo -e "${CYAN}${BOLD}╚═══════════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Show which services will be tested
if [ ${#SERVICES_TO_TEST[@]} -eq ${#ALL_SERVICES[@]} ]; then
    echo -e "${CYAN}Testing: ${BOLD}ALL services${NC}"
else
    echo -e "${CYAN}Testing: ${BOLD}${SERVICES_TO_TEST[*]}${NC}"
fi
echo ""

echo -e "${YELLOW}📋 Tests include:${NC}"
echo "   • Static analysis (flake8, pylint, eslint)"
echo "   • Integration tests (pytest, jest)"
echo ""
echo -e "${YELLOW}⏱️  This may take a few minutes depending on your machine...${NC}"
echo ""

# Clean up any leftover Docker resources from previous runs
echo -e "${CYAN}Cleaning up any leftover Docker resources from previous runs...${NC}"
cleanup_all_docker
echo ""

read -p "Press ENTER to continue or Ctrl+C to cancel..."
echo ""

# Function to print section headers
print_header() {
    echo ""
    echo -e "${BLUE}============================================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}============================================================${NC}"
    echo ""
}

# Function to print test status
print_status() {
    local service=$1
    local test_type=$2
    local status=$3
    
    if [ "$status" = "PASSED" ]; then
        echo -e "${GREEN}✓${NC} $service - $test_type: ${GREEN}PASSED${NC}"
    else
        echo -e "${RED}✗${NC} $service - $test_type: ${RED}FAILED${NC}"
    fi
}

# Function to run a test and track results
run_test() {
    local test_name=$1
    shift
    local test_command=("$@")
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    
    if "${test_command[@]}"; then
        print_status "$test_name" "Test" "PASSED"
        PASSED_TESTS=$((PASSED_TESTS + 1))
        return 0
    else
        print_status "$test_name" "Test" "FAILED"
        FAILED_TESTS=$((FAILED_TESTS + 1))
        FAILED_TEST_NAMES+=("$test_name")
        return 1
    fi
}

# Function to ensure venv exists for a Python service
ensure_venv() {
    local service_dir=$1
    local service_name=$(basename "$service_dir")
    
    if [ ! -d "$service_dir/venv" ]; then
        echo -e "${YELLOW}⚠  Virtual environment not found for $service_name${NC}"
        echo -e "${CYAN}   Creating new virtual environment...${NC}"
        
        if ! (cd "$service_dir" && python3 -m venv venv); then
            echo -e "${RED}   Failed to create virtual environment!${NC}"
            return 1
        fi
        
        echo -e "${CYAN}   Installing dependencies from requirements.txt...${NC}"
        if ! (cd "$service_dir" && source venv/bin/activate && pip install -q --upgrade pip && pip install -q -r requirements.txt); then
            echo -e "${RED}   Failed to install dependencies!${NC}"
            return 1
        fi
        
        echo -e "${GREEN}   ✓ Virtual environment created successfully${NC}"
    else
        echo -e "${CYAN}   Using existing virtual environment${NC}"
    fi
}

# Function to check if a service should be tested
should_test_service() {
    local service=$1
    [[ " ${SERVICES_TO_TEST[@]} " =~ " ${service} " ]]
}

# ============================================================================
# ACCOUNT SERVICE TESTS
# ============================================================================
if should_test_service "account"; then
    print_header "ACCOUNT SERVICE - Static Analysis & Tests"

    ensure_venv "account-service"

    echo "Running account-service flake8..."
    run_test "account-flake8" bash -c "cd account-service && source venv/bin/activate && pip install -q flake8 && flake8 . --exclude=venv,tests"

    echo "Running account-service pylint..."
    run_test "account-pylint" bash -c "cd account-service && source venv/bin/activate && pip install -q pylint && pylint --fail-under=7 app.py models.py"

    echo "Running account-service integration tests..."
    cleanup_docker "account-service"
    run_test "account-integration-tests" bash -c "cd account-service && docker compose -f ci/compose.test.yaml up --exit-code-from account-pytest --abort-on-container-exit"
    cleanup_docker "account-service"
fi

# ============================================================================
# CART SERVICE TESTS
# ============================================================================
if should_test_service "cart"; then
    print_header "CART SERVICE - Static Analysis & Tests"

    echo "Running cart-service eslint..."
    run_test "cart-eslint" bash -c "cd cart-service && npm ci --silent && npm run lint"

    echo "Running cart-service integration tests..."
    cleanup_docker "cart-service"
    run_test "cart-integration-tests" bash -c "cd cart-service && docker compose -f ci/compose.test.yaml up --exit-code-from cart-jest --abort-on-container-exit"
    cleanup_docker "cart-service"
fi

# ============================================================================
# INVENTORY SERVICE TESTS
# ============================================================================
if should_test_service "inventory"; then
    print_header "INVENTORY SERVICE - Static Analysis & Tests"

    ensure_venv "inventory-service"

    echo "Running inventory-service flake8..."
    run_test "inventory-flake8" bash -c "cd inventory-service && source venv/bin/activate && pip install -q flake8 && flake8 src"

    echo "Running inventory-service pylint..."
    run_test "inventory-pylint" bash -c "cd inventory-service && source venv/bin/activate && pip install -q -r requirements.txt && pip install -q pylint && pylint --fail-under=7 src"

    echo "Running inventory-service integration tests..."
    cleanup_docker "inventory-service"
    run_test "inventory-integration-tests" bash -c "cd inventory-service && docker compose -f ci/compose.test.yaml up --exit-code-from inventory-pytest --abort-on-container-exit"
    cleanup_docker "inventory-service"
fi

# ============================================================================
# NOTIFICATION SERVICE TESTS
# ============================================================================
if should_test_service "notification"; then
    print_header "NOTIFICATION SERVICE - Static Analysis & Tests"

    ensure_venv "notification-service"

    echo "Running notification-service flake8..."
    run_test "notification-flake8" bash -c "cd notification-service && source venv/bin/activate && pip install -q flake8 && flake8 src"

    echo "Running notification-service pylint..."
    run_test "notification-pylint" bash -c "cd notification-service && source venv/bin/activate && pip install -q -r requirements.txt && pip install -q pylint && pylint --fail-under=7 src"

    echo "Running notification-service integration tests..."
    cleanup_docker "notification-service"
    run_test "notification-integration-tests" bash -c "cd notification-service && docker compose -f ci/compose.test.yaml up --abort-on-container-exit --exit-code-from test-runner"
    cleanup_docker "notification-service"
fi

# ============================================================================
# ORCHESTRATOR SERVICE TESTS
# ============================================================================
if should_test_service "orchestrator"; then
    print_header "ORCHESTRATOR SERVICE - Static Analysis & Tests"

    ensure_venv "orchestrator-service"

    echo "Running orchestrator-service flake8..."
    run_test "orchestrator-flake8" bash -c "cd orchestrator-service && source venv/bin/activate && pip install -q flake8 && flake8 src"

    echo "Running orchestrator-service pylint..."
    run_test "orchestrator-pylint" bash -c "cd orchestrator-service && source venv/bin/activate && pip install -q -r requirements.txt && pip install -q pylint && pylint --fail-under=7 src"

    echo "Running orchestrator-service integration tests..."
    cleanup_docker "orchestrator-service"
    run_test "orchestrator-integration-tests" bash -c "cd orchestrator-service && docker compose -f ci/compose.test.yaml up --exit-code-from orchestrator-pytest --abort-on-container-exit"
    cleanup_docker "orchestrator-service"
fi

# ============================================================================
# ORDER SERVICE TESTS
# ============================================================================
if should_test_service "order"; then
    print_header "ORDER SERVICE - Static Analysis & Tests"

    ensure_venv "order-service"

    echo "Running order-service flake8..."
    run_test "order-flake8" bash -c "cd order-service && source venv/bin/activate && pip install -q flake8 && flake8 src/ --max-line-length=120 --exclude=__pycache__,venv"

    echo "Running order-service pylint..."
    run_test "order-pylint" bash -c "cd order-service && source venv/bin/activate && pip install -q -r requirements.txt && pip install -q pylint && pylint --fail-under=7 src/*.py"

    echo "Running order-service integration tests..."
    cleanup_docker "order-service"
    run_test "order-integration-tests" bash -c "cd order-service && docker compose -f ci/compose.test.yaml up --exit-code-from order-pytest --abort-on-container-exit"
    cleanup_docker "order-service"
fi

# ============================================================================
# PAYMENT SERVICE TESTS
# ============================================================================
if should_test_service "payment"; then
    print_header "PAYMENT SERVICE - Static Analysis & Tests"

    echo "Running payment-service eslint..."
    # Note: eslint is set to allow_failure in CI, so we don't exit on error for this one
    if bash -c "cd payment-service && npm ci --silent && npm run lint"; then
        print_status "payment-eslint" "Test" "PASSED"
        TOTAL_TESTS=$((TOTAL_TESTS + 1))
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${YELLOW}⚠${NC} payment-eslint: ${YELLOW}FAILED (but marked as allow_failure in CI)${NC}"
        TOTAL_TESTS=$((TOTAL_TESTS + 1))
        PASSED_TESTS=$((PASSED_TESTS + 1))
    fi

    echo "Running payment-service integration tests..."
    cleanup_docker "payment-service"
    run_test "payment-integration-tests" bash -c "cd payment-service && docker compose -f ci/compose.test.yaml up --exit-code-from payment-test --abort-on-container-exit"
    cleanup_docker "payment-service"
fi

# ============================================================================
# FINAL CLEANUP
# ============================================================================
echo ""
echo -e "${CYAN}Performing final cleanup...${NC}"
cleanup_all_docker

# ============================================================================
# SUMMARY
# ============================================================================
print_header "TEST SUMMARY"

echo "Total tests run: $TOTAL_TESTS"
echo -e "${GREEN}Passed: $PASSED_TESTS${NC}"
echo -e "${RED}Failed: $FAILED_TESTS${NC}"
echo ""

if [ $FAILED_TESTS -gt 0 ]; then
    echo -e "${RED}Failed tests:${NC}"
    for test in "${FAILED_TEST_NAMES[@]}"; do
        echo -e "  ${RED}✗${NC} $test"
    done
    echo ""
    echo -e "${RED}╔═══════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${RED}║                                                                   ║${NC}"
    echo -e "${RED}║  ❌ TESTS FAILED - DO NOT PUSH TO GIT                             ║${NC}"
    echo -e "${RED}║                                                                   ║${NC}"
    echo -e "${RED}║  Fix the failed tests above before pushing your changes.         ║${NC}"
    echo -e "${RED}║  This will save you from CI pipeline failures!                   ║${NC}"
    echo -e "${RED}║                                                                   ║${NC}"
    echo -e "${RED}╚═══════════════════════════════════════════════════════════════════╝${NC}"
    echo ""
    exit 1
else
    echo -e "${GREEN}╔═══════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║                                                                   ║${NC}"
    echo -e "${GREEN}║  ✅ ALL TESTS PASSED - SAFE TO PUSH!                              ║${NC}"
    echo -e "${GREEN}║                                                                   ║${NC}"
    echo -e "${GREEN}║  Your changes are ready to be pushed to Git.                     ║${NC}"
    echo -e "${GREEN}║  GitLab CI should pass without issues.                           ║${NC}"
    echo -e "${GREEN}║                                                                   ║${NC}"
    echo -e "${GREEN}╚═══════════════════════════════════════════════════════════════════╝${NC}"
    echo ""
    echo -e "${CYAN}Next steps:${NC}"
    echo "  git add ."
    echo "  git commit -m \"Your commit message\""
    echo "  git push origin main"
    echo ""
    exit 0
fi