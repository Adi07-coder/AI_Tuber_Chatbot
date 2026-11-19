@echo off
set "LMS_PATH=%USERPROFILE%\.lmstudio\bin\lms.exe"
set "MODEL_REL_PATH=..\..\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf"
set "MODEL_FULL_PATH=C:\Users\Aditya\Downloads\NLP\llm model\qwen2.5-coder-7b-instruct-q4_k_m.gguf"

if not exist "%LMS_PATH%" (
    echo [ERROR] LM Studio CLI not found at "%LMS_PATH%".
    exit /b 1
)

echo [Target Model Path]: %MODEL_FULL_PATH%
echo [Relative Path]: .\%MODEL_REL_PATH%
echo.
"%LMS_PATH%" status
echo.
"%LMS_PATH%" ps
