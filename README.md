# ai-chan-3d-kr

[한국 AI 캐릭터 시트](https://github.com/nonunsaram/ai-chan-sheets-kr)에 담긴 캐릭터를 3D로 옮기는 비공식 팬 프로젝트입니다. **지피쨩**, **제미나이쨩**, **클로드쨩**의 표정과 동작을 바꿔 가며 여러 각도에서 살펴볼 수 있습니다.

[![지피쨩의 얼굴, 재킷을 입은 전신, 노을 아래에서 달리는 모습](docs/GP-chan.jpg)](characters/gptchan/README.md)

[![제미나이쨩의 얼굴, 블라우스와 주름치마 차림의 전신, 노을 아래에서 달리는 모습](docs/Gemini-chan.jpg)](characters/geminichan/README.md)

[![클로드쨩의 얼굴, 조끼와 주름치마 차림의 전신, 노을 아래에서 달리는 모습](docs/Claude-chan.jpg)](characters/claudechan/README.md)

[시작하기](#시작하기) · [뷰어 화면](#뷰어-화면) · [지피쨩 영상](#지피쨩-대기-동작) · [제미나이쨩 영상](#제미나이쨩-대기-동작) · [클로드쨩 영상](#클로드쨩-대기-동작)

## 캐릭터

| 캐릭터 | ID | 디자인 시트 | 3D 모델 |
| --- | --- | --- | --- |
| 지피쨩 · GP-chan | `gptchan` | [원안](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/gptchan/original) | [뷰어 사용법](characters/gptchan/README.md) · [GLB](GP-chan.glb) · [Blender](GP-chan.blend) |
| 클로드쨩 · Claude-chan | `claudechan` | [원안](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/claudechan/original) | [뷰어 사용법](characters/claudechan/README.md) · [GLB](Claude-chan.glb) · [Blender](Claude-chan.blend) |
| 제미나이쨩 · Gemini-chan | `geminichan` | [원안](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/geminichan/original) | [뷰어 사용법](characters/geminichan/README.md) · [GLB](Gemini-chan.glb) · [Blender](Gemini-chan.blend) |
| 그록쨩 · Grok-chan | `grokchan` | [원안](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/grokchan/original) · [수정안](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/grokchan/revision) | 시트만 있음 |

캐릭터 ID는 원본 시트의 폴더명과 같습니다. 지피쨩의 원본 표기는 GPT-chan이며, 3D 파일명에는 GP-chan을 사용합니다.

## 시작하기

**`GP-chan.html`, `Gemini-chan.html`, `Claude-chan.html` 중 하나가 있다면** 원하는 파일을 두 번 클릭해 WebGL 2를 지원하는 브라우저에서 여세요. 이 파일 하나로 오프라인에서 실행할 수 있습니다. 마우스 왼쪽 버튼으로 드래그하면 시점이 회전하고, 오른쪽 버튼으로 드래그하면 화면이 이동합니다.

**저장소를 처음 복제했다면** Node.js 22 이상과 npm을 설치하고 저장소 최상위 폴더에서 실행하세요.

```sh
npm ci
npm run build -- gptchan
npm run build -- geminichan
npm run build -- claudechan
```

원하는 캐릭터의 빌드 명령만 실행해도 됩니다. 저장소 최상위에 지피쨩은 `GP-chan.html`, 제미나이쨩은 `Gemini-chan.html`, 클로드쨩은 `Claude-chan.html`로 만들어집니다. 뷰어에는 선택한 캐릭터의 모델과 텍스처가 들어갑니다. 생성한 HTML은 Git에서 제외합니다.

## 뷰어 화면

이미지를 누르면 원본 크기로 볼 수 있습니다. 각 갤러리 아래에서 모바일 화면도 펼쳐 볼 수 있습니다.

### 지피쨩

| 옅은 미소 · 얼굴 확대 | 재킷 뒷면 · 후드 확대 |
| :---: | :---: |
| [![낮 조명에서 옅은 미소를 짓는 지피쨩과 표정 조절 패널](docs/gp-chan/viewer-face.jpg)](docs/gp-chan/viewer-face.jpg) | [![재킷의 후드와 등판 로고를 뒤에서 본 모습](docs/gp-chan/viewer-hood.jpg)](docs/gp-chan/viewer-hood.jpg) |
| **밤 · 홀터넥 차림으로 전력 질주** | **노을 · 재킷을 입고 달리기** |
| [![밤 조명에서 홀터넥 차림으로 전력 질주하는 지피쨩](docs/gp-chan/viewer-sprint.jpg)](docs/gp-chan/viewer-sprint.jpg) | [![노을을 배경으로 재킷을 입고 달리는 지피쨩의 옆모습](docs/gp-chan/viewer-run.jpg)](docs/gp-chan/viewer-run.jpg) |

<details>
<summary>지피쨩 모바일 뷰어 화면 보기</summary>

| 얼굴 확대 | 달리기 | 대기 |
| :---: | :---: | :---: |
| [![모바일 뷰어에서 얼굴을 확대한 모습과 하단 표정 조절 패널](docs/gp-chan/mobile-face.jpg)](docs/gp-chan/mobile-face.jpg) | [![모바일 뷰어에서 노을을 배경으로 달리는 모습](docs/gp-chan/mobile-run.jpg)](docs/gp-chan/mobile-run.jpg) | [![모바일 뷰어에서 밤 조명으로 본 대기 자세](docs/gp-chan/mobile-idle.jpg)](docs/gp-chan/mobile-idle.jpg) |

</details>

### 제미나이쨩

| 낮 · 얼굴과 표정 | 밤 · 눈동자 확대 |
| :---: | :---: |
| [![낮 조명에서 미소 짓는 제미나이쨩의 얼굴과 양 갈래 머리](docs/gemini-chan/viewer-face.jpg)](docs/gemini-chan/viewer-face.jpg) | [![밤 조명에서 정면으로 본 푸른 눈동자와 금빛 별](docs/gemini-chan/viewer-eyes.jpg)](docs/gemini-chan/viewer-eyes.jpg) |
| **블라우스 · 리본과 멜빵** | **노을 · 전력 질주** |
| [![흰 블라우스 위의 청록색 리본과 멜빵에 달린 별 장식](docs/gemini-chan/viewer-ribbon.jpg)](docs/gemini-chan/viewer-ribbon.jpg) | [![노을을 배경으로 전력 질주하는 제미나이쨩의 옆모습](docs/gemini-chan/viewer-sprint.jpg)](docs/gemini-chan/viewer-sprint.jpg) |

<details>
<summary>제미나이쨩 모바일 뷰어 화면 보기</summary>

| 얼굴 확대 | 달리기 | 대기 |
| :---: | :---: | :---: |
| [![모바일에서 본 제미나이쨩의 얼굴과 하단 표정 조절 패널](docs/gemini-chan/mobile-face.jpg)](docs/gemini-chan/mobile-face.jpg) | [![노을 아래에서 달리는 제미나이쨩의 옆모습과 재생 위치 조절 막대](docs/gemini-chan/mobile-run.jpg)](docs/gemini-chan/mobile-run.jpg) | [![밤 조명에서 대기 중인 제미나이쨩과 모바일 동작 선택 화면](docs/gemini-chan/mobile-idle.jpg)](docs/gemini-chan/mobile-idle.jpg) |

</details>

### 클로드쨩

| 낮 · 앞머리와 눈동자 | 뒷모습 · 반묶음과 땋은 머리 |
| :---: | :---: |
| [![옆으로 흐르는 앞머리와 보랏빛에서 호박색으로 이어지는 눈동자](docs/claude-chan/viewer-face.jpg)](docs/claude-chan/viewer-face.jpg) | [![양옆에서 모여 하나로 이어지는 땋은 머리와 금빛 머리끈](docs/claude-chan/viewer-braid.jpg)](docs/claude-chan/viewer-braid.jpg) |
| **소품 · 안경** | **노을 · 전력 질주** |
| [![짙은 갈색 안경을 쓴 클로드쨩](docs/claude-chan/viewer-glasses.jpg)](docs/claude-chan/viewer-glasses.jpg) | [![노을 아래에서 긴 머리를 흩날리며 달리는 모습](docs/claude-chan/viewer-sprint.jpg)](docs/claude-chan/viewer-sprint.jpg) |

<details>
<summary>클로드쨩 모바일 뷰어 화면 보기</summary>

| 얼굴 확대 | 달리기 | 대기 |
| :---: | :---: | :---: |
| [![모바일에서 본 클로드쨩의 얼굴과 표정 조절 패널](docs/claude-chan/mobile-face.jpg)](docs/claude-chan/mobile-face.jpg) | [![모바일에서 옆으로 본 달리기 동작](docs/claude-chan/mobile-run.jpg)](docs/claude-chan/mobile-run.jpg) | [![모바일에서 본 클로드쨩의 대기 자세](docs/claude-chan/mobile-idle.jpg)](docs/claude-chan/mobile-idle.jpg) |

</details>

## 대기 동작

왼쪽은 낮 조명에서 본 얼굴, 오른쪽은 노을 아래의 전신입니다. 미리보기는 3초마다 반복됩니다. 12초짜리 전체 영상에서는 카메라가 정면 가까이에서 옆으로 천천히 돌았다가 처음 위치로 돌아옵니다.

### 지피쨩 대기 동작

[![지피쨩의 대기 동작을 두 시점에서 담은 3초 반복 미리보기](docs/gp-chan/idle.webp)](docs/gp-chan/idle.mp4)

[지피쨩 대기 동작 영상 내려받기](https://raw.githubusercontent.com/papegoja/ai-chan-3d-kr/main/docs/gp-chan/idle.mp4) · MP4 · 12초 · 1920 × 1080 · 60 fps

### 제미나이쨩 대기 동작

[![제미나이쨩의 대기 동작을 낮과 노을 조명으로 나란히 담은 3초 반복 미리보기](docs/gemini-chan/idle.webp)](docs/gemini-chan/idle.mp4)

[제미나이쨩 대기 동작 영상 내려받기](https://raw.githubusercontent.com/papegoja/ai-chan-3d-kr/main/docs/gemini-chan/idle.mp4) · MP4 · 12초 · 1920 × 1080 · 60 fps

### 클로드쨩 대기 동작

[![클로드쨩의 얼굴과 전신을 나란히 담은 3초 반복 미리보기](docs/claude-chan/idle.webp)](docs/claude-chan/idle.mp4)

[클로드쨩 대기 동작 영상 내려받기](https://raw.githubusercontent.com/papegoja/ai-chan-3d-kr/main/docs/claude-chan/idle.mp4) · MP4 · 12초 · 1920 × 1080 · 60 fps

## 캐릭터별 작업

| 명령 | 기능 |
| --- | --- |
| `npm run characters` | 캐릭터 ID와 3D 모델 유무, 원본 시트 링크를 표시합니다. |
| `npm run build -- gptchan` | 저장소의 배포용 모델로 지피쨩 뷰어를 만듭니다. |
| `npm run model -- gptchan` | Python과 NumPy로 두 정밀도의 GLB를 `build/`에 만듭니다. |
| `npm run build -- gptchan --from-build` | 새 GLB를 사용해 `build/GP-chan.html`을 만듭니다. |
| `npm run blend -- gptchan` | Blender로 `build/GP-chan.blend`를 만듭니다. |
| `npm run build -- geminichan` | 저장소의 배포용 모델로 제미나이쨩 뷰어를 만듭니다. |
| `npm run model -- geminichan` | `GP-chan.glb`의 뼈대와 표정 데이터를 바탕으로 `build/Gemini-chan.glb`를 만듭니다. |
| `npm run build -- geminichan --from-build` | 새 GLB를 사용해 `build/Gemini-chan.html`을 만듭니다. |
| `npm run blend -- geminichan` | Blender로 `build/Gemini-chan.blend`를 만듭니다. |
| `npm run build -- claudechan` | 저장소의 배포용 모델로 클로드쨩 뷰어를 만듭니다. |
| `npm run model -- claudechan` | `GP-chan.glb`의 뼈대와 표정 데이터를 바탕으로 `build/Claude-chan.glb`를 만듭니다. |
| `npm run build -- claudechan --from-build` | 새 GLB를 사용해 `build/Claude-chan.html`을 만듭니다. |
| `npm run blend -- claudechan` | Blender로 `build/Claude-chan.blend`를 만듭니다. |
| `npm test` | 캐릭터 선택과 등록된 모델을 검사합니다. |
| `npm run test:viewer -- <ID>` | 지정한 캐릭터의 최상위 폴더 뷰어를 Chromium에서 오프라인으로 검사합니다. `--from-build`를 덧붙이면 `build/`의 뷰어를 검사합니다. |

캐릭터 ID를 생략하면 지피쨩을 선택합니다. 시트만 있는 캐릭터를 지정하면 해당 시트의 링크를 알려 주고 작업을 중단합니다. 자세한 빌드 환경과 단축키는 [지피쨩 안내](characters/gptchan/README.md), [제미나이쨩 안내](characters/geminichan/README.md), [클로드쨩 안내](characters/claudechan/README.md)를 참고하세요.

## 새 캐릭터 추가하기

1. [캐릭터 목록](characters/catalog.json)에서 원본 시트의 ID와 버전을 확인합니다. 새 ID라면 이름과 시트 버전을 등록합니다.
2. `characters/<ID>/`에 캐릭터별 소스와 안내 문서를 둡니다. [지피쨩 폴더](characters/gptchan/)처럼 `model/bake.mjs`에서 모델을 만들고, `viewer/build.mjs`에서 [공통 빌드 함수](scripts/standalone.mjs)를 불러와 뷰어를 만듭니다. 뼈대, 의상, 표정은 캐릭터별로 정의합니다.
3. 배포 파일과 `build/`의 작업 파일에 캐릭터별로 다른 이름을 사용합니다. Blender 내보내기는 `blender/build.mjs`, 뷰어 검사는 `tests/viewer.mjs`, 모델 검사는 `tests/*.test.mjs`에 둡니다.
4. 캐릭터 ID를 지정해 빌드와 재생을 확인한 뒤 위 표에 모델과 사용법을 연결합니다.

## 디자인과 출처

시트와 [원작 크레딧](https://github.com/nonunsaram/ai-chan-sheets-kr/blob/414d2538895559a8115a303a0ce03f4176ad9480/CREDITS.md)은 nonunsaram의 [ai-chan-sheets-kr](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480) 기준입니다. 원본 저장소의 [CC0 선언](licenses/ai-chan-sheets-kr.txt)은 해당 저장소의 자체 기여분에 적용됩니다. 제삼자의 캐릭터와 상표에 대한 권리는 각 권리자에게 있습니다. 뷰어에 포함된 Three.js에는 [MIT 라이선스](licenses/three.txt)가 적용됩니다.
