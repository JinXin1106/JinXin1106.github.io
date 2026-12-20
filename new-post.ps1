param([Parameter(Mandatory = $true)][string]$Name)
# 用法: .\new-post.ps1 我的文章标题
& "$PSScriptRoot\.bin\hugo.exe" new content "posts\$Name.md"
