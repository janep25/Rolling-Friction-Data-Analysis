# USAYPT Rolling Friction Analyzer

An interactive, browser-based data analysis platform for the **USAYPT Rolling Friction experiment**. The program processes experimental measurements exported from PASCO Capstone, converts time-based measurements into spatial coordinates, applies noise-reduction filters, calculates numerical derivatives, and generates interactive visualizations.

The website is designed to make experimental data analysis more accessible, reproducible, and transparent while preserving the original measurements.

---

## 1. Project Overview

The Rolling Friction Analyzer provides tools to examine how normal force changes as a bicycle wheel travels across a force plate.

Experimental measurements are initially recorded as functions of time. However, analyzing force as a function of position allows measurements to be compared spatially across the force plate.

The program therefore converts the original time-based measurements into position-based data using a calibration procedure.

It also provides filtering methods to reduce measurement noise while retaining important experimental features.

### Main Objectives

- Process experimental data exported from PASCO Capstone.
- Organize multiple experimental runs.
- Convert time measurements into position measurements.
- Apply configurable noise-reduction filters.
- Calculate the spatial derivative of normal force.
- Generate interactive graphs for experimental analysis.
- Compare original and filtered measurements.
- Export processed measurements for additional analysis.

---

## 2. Repository Structure

```text
usaypt-rolling-friction/
│
├── index.html
├── style.css
├── script.js
└── README.md
```

| File | Purpose |
|---|---|
| `index.html` | Defines the website structure, input controls, and graph containers. |
| `style.css` | Controls the website's layout, colors, spacing, and appearance. |
| `script.js` | Handles file processing, calculations, filtering, graph generation, and data export. |
| `README.md` | Documents the project and explains how to use it. |

---

## 3. Installation and Setup

The program is designed to run directly in a web browser.

### Option A: Run Locally

1. Download or clone the repository.
2. Place `index.html`, `style.css`, and `script.js` in the same folder.
3. Open `index.html` in a modern web browser.
4. Upload an experimental CSV file exported from PASCO Capstone.

### Option B: Deploy Using GitHub Pages

1. Create a GitHub repository.
2. Upload the three program files and this README.
3. Open the repository's **Settings**.
4. Navigate to **Pages**.
5. Select the deployment source and choose the `main` branch and root folder.
6. Save the settings.
7. Open the generated GitHub Pages URL.

The website can then be accessed through its public URL.

**Note:** GitHub Pages hosts the website itself. Experimental data are processed locally in the user's browser rather than being uploaded to the repository.

---

## 4. Experimental Data Input

The current version accepts CSV files exported from PASCO Capstone.

The program attempts to identify the following columns:

| Variable | Description | Unit |
|---|---|---|
| Time | Time of each measurement | s |
| Normal Force | Measured normal force | N |
| Run / Trial | Optional experimental run identifier | — |

The program uses the time and normal force columns to construct the experimental dataset.

If a run identifier is present, measurements are grouped into separate experimental runs.

If no run identifier is present, the entire CSV is treated as one run.

### Data Preservation

The program maintains separate arrays for original and processed measurements.

- `time`: Original timestamps.
- `rawForce`: Original normal force measurements.
- `position`: Converted spatial coordinates.
- `filteredForce`: Filtered normal force measurements.
- `derivative`: Calculated spatial derivative.

Filtering does not overwrite the original force measurements or timestamps.

---

## 5. Time-to-Position Conversion

The original experimental data are recorded as a function of time.

To convert these measurements into a function of position, the user identifies the times when the wheel enters and exits the force plate.

The force plate length is currently set to **370 mm** by default.

### Step 1: Calculate Average Velocity

Average velocity across the force plate is calculated using:

$$
v=\frac{L}{t_{\mathrm{exit}}-t_{\mathrm{entry}}}
$$

Where:

- $v$ = average velocity (mm/s)
- $L$ = force plate length (mm)
- $t_{\mathrm{exit}}$ = wheel exit time (s)
- $t_{\mathrm{entry}}$ = wheel entry time (s)

### Step 2: Convert Time to Position

Each timestamp is converted into a position coordinate:

$$
x(t)=v(t-t_{\mathrm{entry}})
$$

This establishes the entry point as 0 mm and the exit point as 370 mm.

The resulting position values are used as the horizontal axis for subsequent force and derivative graphs.

The conversion uses an average-velocity assumption across the plate.

---

## 6. Noise-Reduction Methods

Experimental force measurements may contain fluctuations caused by sensor noise, vibration, mechanical interactions, and other sources.

The program provides several filtering methods intended to reduce unwanted fluctuations while preserving meaningful experimental behavior.

### A. Savitzky-Golay Filter

The Savitzky-Golay filter uses local polynomial fitting to smooth measurements.

Rather than simply averaging neighboring points, it fits a polynomial to a moving window and evaluates the fitted curve at the center point.

This can preserve broader peaks and valleys better than some simple averaging methods.

**Adjustable parameter:** Window size.

A larger window generally produces stronger smoothing, but an excessively large window may distort genuine experimental features.

### B. Median Filter

The median filter replaces each measurement with the median of its neighboring samples.

It is particularly useful for reducing isolated spikes.

**Adjustable parameter:** Window size.

### C. Butterworth Low-Pass Filter

The Butterworth filter reduces high-frequency fluctuations while retaining lower-frequency signal components.

The current implementation uses a second-order low-pass filter applied in forward and reverse directions.

**Adjustable parameter:** Cutoff frequency (Hz).

This implementation requires approximately uniformly spaced timestamps and a cutoff frequency below the Nyquist frequency.

### D. No Filtering

The user can select no filtering to examine the original measurements without applying a smoothing algorithm.

### Important Scientific Consideration

No filtering method can guarantee that all removed variation represents noise.

Real experimental behavior and measurement noise can overlap in frequency and magnitude.

Therefore, filtered measurements should always be compared with the original dataset. Filter parameters should be justified rather than selected solely because they produce smoother graphs.

---

## 7. Numerical Derivative

The program calculates the spatial derivative of normal force:

$$
\frac{dF_N}{dx}
$$

Where:

- $F_N$ = normal force (N)
- $x$ = position (mm)

The resulting derivative has units of:

$$
\mathrm{N/mm}
$$

### Numerical Method

The program uses finite differences.

For interior measurements, it applies the central difference approximation:

$$
\left.\frac{dF_N}{dx}\right|_i
\approx
\frac{F_{N,i+1}-F_{N,i-1}}
{x_{i+1}-x_{i-1}}
$$

At the first and last measurements, forward and backward differences are used, respectively.

The derivative is calculated using the filtered force measurements.

Differentiation can amplify high-frequency noise, making comparisons between raw and filtered signals especially important.

---

## 8. Data Visualizations

The program uses Plotly to generate interactive graphs.

### Normal Force vs. Position

Displays:

- Original normal force measurements.
- Filtered normal force measurements.

The original measurements are displayed in pink, while filtered measurements are displayed in a lighter pink.

This allows the user to evaluate how filtering changes the experimental signal.

### Derivative vs. Position

Displays the spatial derivative of filtered normal force.

The derivative is displayed in blue.

This visualization helps identify regions where normal force changes rapidly.

### Derivative Stem Visualization

Displays individual derivative measurements as vertical stems extending from zero.

This provides another way to examine positive and negative changes across the force plate.

### Interactive Features

Plotly supports:

- Zooming.
- Panning.
- Hovering over individual measurements.
- Examining numerical coordinates.
- Resetting the graph view.

---

## 9. Filtering Validation

The program provides quantitative comparisons between original and filtered measurements.

Current validation metrics include:

| Metric | Purpose |
|---|---|
| Original maximum force | Identifies the highest original measurement. |
| Filtered maximum force | Identifies the highest filtered measurement. |
| Original minimum force | Identifies the lowest original measurement. |
| Filtered minimum force | Identifies the lowest filtered measurement. |
| Maximum-force difference | Measures the change in the maximum force. |
| Minimum-force difference | Measures the change in the minimum force. |
| Root Mean Square Error (RMSE) | Quantifies the overall difference between original and filtered measurements. |
| Maximum pointwise change | Identifies the largest individual difference between the datasets. |

The RMSE is calculated as:

$$
RMSE=
\sqrt{
\frac{1}{n}
\sum_{i=1}^{n}
(F_{i,\mathrm{raw}}-F_{i,\mathrm{filtered}})^2
}
$$

These measurements help evaluate how strongly the filtering process changes the experimental data.

However, they do not independently establish whether the removed fluctuations were noise or genuine physical behavior.

---

## 10. Data Export

The program allows users to export processed experimental measurements as a CSV file.

The exported file includes:

- Original time (s).
- Converted position (mm).
- Original normal force (N).
- Filtered normal force (N).
- Spatial derivative (N/mm).

This allows the processed data to be examined in other software, including Excel, Python, MATLAB, or other scientific analysis platforms.

The original measurements are retained in the exported file for comparison.

---

## 11. Current Limitations and Future Development

The current implementation is an initial version of the analysis platform. Several capabilities require further development and testing.

| Feature | Current status |
|---|---|
| CSV upload | Implemented |
| Multiple CSV file selection | Implemented |
| Run grouping by identifier column | Implemented |
| Run selection | Implemented |
| Time-to-position conversion | Implemented |
| Savitzky-Golay filtering | Implemented |
| Median filtering | Implemented |
| Butterworth filtering | Implemented, with uniform-sampling requirements |
| Original vs. filtered force graph | Implemented |
| Spatial derivative calculation | Implemented |
| Derivative line graph | Implemented |
| Derivative stem visualization | Implemented |
| Basic filtering validation | Implemented |
| CSV export | Implemented |
| Native PASCO `.cap` file parsing | Not yet implemented |
| Automatic entry/exit detection | Not yet implemented |
| Raw vs. filtered derivative comparison | Not yet implemented |
| Advanced derivative feature validation | Not yet implemented |

Future development may include:

- Direct parsing of native PASCO `.cap` files.
- Improved extraction of multiple runs from different PASCO export formats.
- Automatic identification of wheel entry and exit.
- More advanced filtering options.
- Quantitative comparison of derivative peaks and their spatial locations.
- Improved filter validation and edge-effect analysis.
- Batch analysis and comparison across experimental runs.
- Additional visualizations of rolling friction behavior.

---

## 12. Technologies Used

| Technology | Purpose |
|---|---|
| HTML | Website structure |
| CSS | Website styling |
| JavaScript | Data processing and calculations |
| Plotly.js | Interactive scientific visualizations |
| PapaParse | CSV file parsing |
| GitHub Pages | Website hosting |

All experimental data processing is performed client-side in the browser.

---

## 13. Scientific Scope

This program is intended to support the analysis of rolling friction experiments by organizing experimental measurements, converting time-based data into spatial data, reducing measurement noise, and examining changes in normal force.

It is an experimental analysis tool rather than a substitute for physical interpretation.

The validity of conclusions drawn from the data depends on appropriate calibration, justified filtering parameters, accurate measurements, and consideration of the experimental setup.

---

**Project:** USAYPT Rolling Friction

**Platform:** Browser-based experimental data analysis

**Primary data source:** PASCO Capstone CSV exports
