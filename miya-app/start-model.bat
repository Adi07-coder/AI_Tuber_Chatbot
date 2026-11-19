@echo off
set "LMS_PATH=%USERPROFILE%\.lmstudio\bin\lms.exe"
set "MODEL_REL_PATH=..\..\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf"
set "MODEL_FULL_PATH=%~dp0%MODEL_REL_PATH%"
set "ALT_MODEL_PATH=C:\Users\Aditya\Downloads\NLP\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf"

if not exist "%LMS_PATH%" (
    echo [ERROR] LM Studio CLI not found at "%LMS_PATH%".
    echo Please make sure LM Studio is installed.
    exit /b 1
)

echo [1/2] Starting LM Studio local server with CORS enabled...
"%LMS_PATH%" server start --cors

echo.
echo [2/2] Loading model from path: "%MODEL_REL_PATH%"...
if exist "%MODEL_FULL_PATH%" (
    "%LMS_PATH%" load "%MODEL_FULL_PATH%" -y
) else if exist "%ALT_MODEL_PATH%" (
    "%LMS_PATH%" load "%ALT_MODEL_PATH%" -y
) else if exist "%~dp0llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf" (
    "%LMS_PATH%" load "%~dp0llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf" -y
) else (
    "%LMS_PATH%" load qwen2.5-coder-7b-instruct -y
)

echo.
echo ====================================================
echo LM Studio Server is running and Qwen model is ready!
echo Model Location: %MODEL_REL_PATH%
echo ====================================================
