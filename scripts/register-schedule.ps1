# 매주 금요일 오후에 주간업무 정리 비서를 실행하는 작업 스케줄러 항목을 만든다 (요구사항 W4).
# 사용: powershell -ExecutionPolicy Bypass -File scripts\register-schedule.ps1 [-At 15:00] [-Day Friday]
# 지우기: Unregister-ScheduledTask -TaskName '사례관리비서실_주간업무' -Confirm:$false
param(
    [string]$At = '15:00',
    [ValidateSet('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday')]
    [string]$Day = 'Friday'
)

$script = Join-Path $PSScriptRoot 'run-weekly-plan.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$script`"" `
    -WorkingDirectory (Split-Path -Parent $PSScriptRoot)
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Day -At $At
# PC가 꺼져 있어 놓쳤으면 켜진 뒤 실행, 노트북 배터리 상태에서도 실행, 30분 넘으면 중단
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

# 로그인한 사용자 권한으로만 실행한다 (Claude 로그인·구글 연결이 사용자 프로필에 있음)
Register-ScheduledTask -TaskName '사례관리비서실_주간업무' -Action $action -Trigger $trigger -Settings $settings `
    -Description '사례관리 비서실 weekly-plan 스킬 예약 실행' -Force | Out-Null

Write-Host "등록함: 매주 $Day $At - $script"
