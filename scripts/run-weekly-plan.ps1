# 주간업무 정리 비서를 헤드리스(claude -p)로 한 번 실행한다. 작업 스케줄러가 이 파일을 부른다.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# 실패는 꼭 기록한다. --week를 빼면 log.mjs가 이번 주 월요일로 채운다.
function Write-Failure([string]$reason) {
    node scripts/log.mjs add --skill weekly-plan --event failed --reason $reason
}

# 구독 한도로 실행되도록 API 키가 있으면 이 실행에서만 뺀다 (있으면 API 요금으로 과금됨)
Remove-Item Env:ANTHROPIC_API_KEY -ErrorAction SilentlyContinue

if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
    Write-Failure '예약 실행 실패(claude 명령을 찾을 수 없음)'
    exit 1
}

# 프롬프트는 영어로 넘긴다 (cmd 경유 시 한글 인자가 깨지는 것 방지). 답변은 CLAUDE.md에 따라 한국어로 나온다.
$prompt = 'Run the weekly-plan skill: draft this week''s work summary and next week''s plan (mode A).'
$global:LASTEXITCODE = $null
try {
    $output = & claude -p $prompt --output-format text 2>&1 | Out-String
    $code = $LASTEXITCODE
} catch {
    $output = $_ | Out-String
    $code = $null
}
if ($null -eq $code) { $code = 1 }

# 마지막 실행 결과는 drafts/에만 둔다 (logs/에는 상담·일정 내용을 남기지 않음)
$output | Out-File -Encoding utf8 (Join-Path $root 'drafts\_예약실행_마지막결과.txt')

if ($code -ne 0) { Write-Failure "예약 실행 실패(종료 코드 $code)" }
exit $code
