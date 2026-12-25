# Khoi Nguyen — Engineering Portfolio

Source for **[akln0401.github.io/portfolio](https://akln0401.github.io/portfolio/)**: digital IC / ASIC design (RTL-to-GDSII, synthesis, DFT, physical design, timing signoff) and cleanroom CMOS/MEMS fabrication.

## Projects

| Project | Summary | Status | Code |
|---|---|---|---|
| [SpikeGrid V1](https://akln0401.github.io/portfolio/projects/spikegrid.html) | Neuromorphic chip with 8,192 spiking neurons and on-chip learning (STDP), Verilog to layout on GF180MCU 180 nm: 19 M transistors, 33.3 MHz. Reads 93.1% of 10,000 MNIST digits in simulation | Layout finished; not manufactured | — |
| [Nuntius](https://akln0401.github.io/portfolio/projects/nuntius/index.html) | Two 60 MHz engines that run communication protocols (UART, I2C, SPI, USB and more) as firmware loaded over SPI. IHP CMOS5L, 8×4 Tiny Tapeout tiles, for the Jane Street ASIC competition | Hardware frozen, DRC/LVS clean; not manufactured yet | [Nuntius](https://github.com/AKLN0401/Nuntius) |
| [RISC-V + INT8 Systolic Array on CFET](https://akln0401.github.io/portfolio/projects/gaa-sysarray.html) | lowRISC Ibex core with a memory-mapped 8×8 INT8 systolic array, RTL to GDS on the MATRIX-A5 research CFET PDK with backside power. 3.8× faster and 2.5× less energy than the CPU-only chip on a 16×16×16 GEMM, at 2.4× the area (simulated on the routed netlists) | In progress | [GAA_SysArray_CFET](https://github.com/AKLN0401/GAA_SysArray_CFET) |
| [Tap-to-Click Glove](https://akln0401.github.io/portfolio/projects/glove.html) | Capstone (team of 6): glove mouse using silver/carbon sensors printed on stretchable TPU | In progress | — |
| [One-Tile int4 NPU for Tiny Tapeout](https://akln0401.github.io/portfolio/projects/npu-tapeout.html) | 2×2 int4 MAC array with per-row clock gating and full scan in one SKY130 tile at 50 MHz. Clock gating cuts core power by 45–59% (simulated) | Layout signed off | [npu-2x2-int4-16bit](https://github.com/AKLN0401/npu-2x2-int4-16bit) |
| [Printed Flexible MEMS Switch](https://akln0401.github.io/portfolio/projects/mems-switch.html) | Lorentz-force MEMS switch printed in silver on polyimide, with electrostatic hold-down | Published, EUROSENSORS 2026 | — |

## Research

- **[Delay-fault detection on a 12 nm RISC-V test chip](https://akln0401.github.io/portfolio/research.html#delay-fault)**: variable D-Q delay flip-flops for transition-fault testing on an RV32IM core, with the CMOS Design and Reliability Group, University of Waterloo. 2-core test chip submitted for fabrication in GF 12LP+; paper pending publication.
- **[Flexible and MEMS sensor fabrication](https://akln0401.github.io/portfolio/research.html)**: CMOS and MEMS process work in the Class 10 Nano-Systems Fabrication Laboratory, University of Manitoba.

## Publication

M. Meybodi, K. Nguyen, T. Chen, C. Shafai, "A Low-Power Printed Flexible Lorentz Force MEMS Switch with Electrostatic Hold-down," EUROSENSORS 2026, pp. 152–153. [doi:10.5162/eurosensors2026/4.4.3](https://doi.org/10.5162/eurosensors2026/4.4.3)

## Repository layout

| Path | Contents |
|---|---|
| `index.html`, `about.html`, `research.html` | Main pages |
| `projects/` | One case-study page per project |
| `css/`, `js/` | Styles and scripts (static site, no build step) |
| `assets/` | Images, CV, publication PDF, 3D model data |
| `tools/` | Python/JS generators for figures and pages (floorplans, die renders, CFET figure) |

## Running locally

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

Deployed with GitHub Pages from `main`.

## Contact

[Email](mailto:anhkhoi_2005@icloud.com) · [LinkedIn](https://www.linkedin.com/in/anhkhoilenguyen/) · [CV](https://akln0401.github.io/portfolio/assets/khoi-nguyen-cv.pdf)
