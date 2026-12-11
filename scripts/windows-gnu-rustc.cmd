@echo off
node "%~dp0windows-gnu-rustc.mjs" %*
exit /b %errorlevel%
