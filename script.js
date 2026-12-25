
/*
=========================================================
USAYPT ROLLING FRICTION ANALYZER
script.js
=========================================================

PURPOSE:
This file handles the experimental data processing
and interactive features of the website.

MAIN FUNCTIONS:
1. Upload CSV files.
2. Extract individual experimental runs.
3. Convert time measurements into position.
4. Apply noise-reduction filters.
5. Calculate the derivative of normal force.
6. Generate interactive graphs.
7. Compare raw and filtered data.
8. Export processed measurements.

SCIENTIFIC DATA RULE:
Original experimental measurements must never be
overwritten by filtering or other processing.

=========================================================
*/


/*
=========================================================
SECTION 1: GLOBAL VARIABLES
=========================================================
*/

// Stores every uploaded experimental run.
let experiments = [];

// Identifies the currently selected experimental run.
let activeRun = null;

// Stores the selected filtering method.
let currentFilter = "savgol";

// Stores the most recently calculated filtered data.
let filteredForce = [];

// Stores the calculated derivative.
let derivative = [];


/*
=========================================================
SECTION 2: HTML ELEMENT REFERENCES
=========================================================

These variables connect JavaScript to the HTML controls.

Using document.getElementById() allows JavaScript to
read user input and update the website.
=========================================================
*/

const fileInput = document.getElementById("fileInput");

const uploadStatus = document.getElementById("uploadStatus");

const runSelector = document.getElementById("runSelector");

const plateLengthInput = document.getElementById("plateLength");

const entryTimeInput = document.getElementById("entryTime");

const exitTimeInput = document.getElementById("exitTime");

const calibrateButton = document.getElementById("calibrateButton");

const velocityOutput = document.getElementById("velocityOutput");

const filterMethodInput = document.getElementById("filterMethod");

const windowSizeInput = document.getElementById("windowSize");

const cutoffFrequencyInput = document.getElementById("cutoffFrequency");

const applyFilterButton = document.getElementById("applyFilterButton");

const filterStatus = document.getElementById("filterStatus");

const exportButton = document.getElementById("exportButton");


/*
=========================================================
SECTION 3: FILE UPLOAD
=========================================================

This section reads CSV files selected by the user.

PapaParse converts CSV text into JavaScript objects.

Each row represents one experimental measurement.

IMPORTANT:
The website processes the uploaded file locally.
It does not send experimental data to GitHub.
=========================================================
*/

fileInput.addEventListener("change", handleFileUpload);


function handleFileUpload(event) {

    // Retrieve every file selected by the user.
    const files = Array.from(event.target.files);

    if (files.length === 0) {
        return;
    }

    // Clear previous experiments before loading new files.
    experiments = [];

    let completedFiles = 0;

    uploadStatus.textContent = "Reading experimental files...";

    // Process each uploaded CSV independently.
    files.forEach((file) => {

        Papa.parse(file, {

            header: true,

            skipEmptyLines: true,

            dynamicTyping: true,

            complete: function (results) {

                try {

                    // Extract individual runs from the CSV.
                    const runs = extractRuns(
                        results.data,
                        file.name
                    );

                    experiments.push(...runs);

                } catch (error) {

                    console.error(error);

                    uploadStatus.textContent =
                        "Error processing " + file.name +
                        ": " + error.message;

                }

                completedFiles++;

                // Wait until every file has finished parsing.
                if (completedFiles === files.length) {

                    if (experiments.length === 0) {

                        uploadStatus.textContent =
                            "No valid experimental runs were found.";

                        return;

                    }

                    // Populate the run selection dropdown.
                    populateRunSelector();

                    // Automatically select the first run.
                    selectRun(0);

                    uploadStatus.textContent =
                        experiments.length +
                        " experimental run(s) loaded successfully.";

                }

            },

            error: function (error) {

                uploadStatus.textContent =
                    "CSV reading error: " + error.message;

            }

        });

    });

}


/*
=========================================================
SECTION 4: COLUMN IDENTIFICATION
=========================================================

PASCO CSV files may use slightly different column names.

These helper functions identify the relevant columns
without requiring one exact header spelling.

If your PASCO export uses unusual column names,
this is one of the first places to customize.
=========================================================
*/


// Converts a column name into a consistent format.
function normalizeHeader(header) {

    return String(header)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

}


// Finds a column based on possible names.
function findColumn(headers, possibleNames) {

    const normalizedHeaders = headers.map(header => ({
        original: header,
        normalized: normalizeHeader(header)
    }));

    // First, look for an exact normalized match.
    for (const name of possibleNames) {

        const target = normalizeHeader(name);

        const match = normalizedHeaders.find(
            item => item.normalized === target
        );

        if (match) {
            return match.original;
        }

    }

    // If no exact match exists, look for a partial match.
    for (const name of possibleNames) {

        const target = normalizeHeader(name);

        const match = normalizedHeaders.find(
            item => item.normalized.includes(target)
        );

        if (match) {
            return match.original;
        }

    }

    return null;

}


/*
=========================================================
SECTION 5: EXTRACT EXPERIMENTAL RUNS
=========================================================

This function identifies the time, normal force,
and optional run identifier columns.

If a run identifier column exists, measurements are
grouped into separate experimental runs.

If no run identifier exists, the entire file is
treated as one run.

IMPORTANT:
This assumes each run is represented by a run/trial
identifier column. Some PASCO exports use separate
columns or sections instead, which need a different parser.
=========================================================
*/

function extractRuns(rows, fileName) {

    if (!rows || rows.length === 0) {
        throw new Error("The CSV file is empty.");
    }

    const headers = Object.keys(rows[0]);

    // Identify the time column.
    const timeColumn = findColumn(
        headers,
        ["Time", "Time (s)", "Timestamp"]
    );

    // Identify the normal force column.
    const forceColumn = findColumn(
        headers,
        [
            "Normal Force",
            "Normal Force (N)",
            "Force Normal"
        ]
    );

    // Identify an optional run identifier column.
    const runColumn = findColumn(
        headers,
        ["Run", "Run Number", "Trial", "Trial Number"]
    );

    if (!timeColumn || !forceColumn) {

        throw new Error(
            "Could not identify the time and normal force columns. " +
            "Check the CSV headers."
        );

    }

    // Group rows by their run identifier.
    const groupedRuns = new Map();

    rows.forEach(row => {

        const time = Number(row[timeColumn]);

        const force = Number(row[forceColumn]);

        // Ignore rows without valid time or force values.
        if (!Number.isFinite(time) || !Number.isFinite(force)) {
            return;
        }

        // Use the run identifier if available.
        // Otherwise, assign every row to one run.
        const runID = runColumn
            ? String(row[runColumn])
            : "1";

        if (!groupedRuns.has(runID)) {
            groupedRuns.set(runID, []);
        }

        groupedRuns.get(runID).push({
            time: time,
            force: force
        });

    });


    // Convert each group into an independent experiment.
    const runs = [];

    for (const [runID, measurements] of groupedRuns) {

        // Sort measurements by their original timestamps.
        measurements.sort((a, b) => a.time - b.time);

        // Store original experimental measurements separately.
        const time = measurements.map(point => point.time);

        const rawForce = measurements.map(point => point.force);

        runs.push({

            fileName: fileName,

            runID: runID,

            // Original measurements: never modify these arrays.
            time: time,

            rawForce: rawForce,

            // Processed arrays begin empty.
            position: [],

            filteredForce: [],

            derivative: [],

            velocity: null,

            entryTime: null,

            exitTime: null

        });

    }

    return runs;

}


/*
=========================================================
SECTION 6: RUN SELECTION
=========================================================

Creates the dropdown options for every uploaded run.

When the user selects another run, the website
switches the active dataset.
=========================================================
*/

function populateRunSelector() {

    runSelector.innerHTML = "";

    experiments.forEach((experiment, index) => {

        const option = document.createElement("option");

        option.value = index;

        option.textContent =
            experiment.fileName +
            " - Run " +
            experiment.runID;

        runSelector.appendChild(option);

    });

}


// Detect when the user selects another run.
runSelector.addEventListener("change", function () {

    const selectedIndex = Number(runSelector.value);

    selectRun(selectedIndex);

});


function selectRun(index) {

    if (!experiments[index]) {
        return;
    }

    // Set the currently selected experiment.
    activeRun = experiments[index];

    // Clear old calibration inputs.
    entryTimeInput.value = "";
    exitTimeInput.value = "";

    velocityOutput.textContent =
        "Velocity: Not calculated";

    // Reset processed measurements for the newly selected run.
    filteredForce = [];
    derivative = [];

    filterStatus.textContent = "No filter applied.";

    // Display the original force measurements.
    drawRawForceGraph();

    // Clear graphs that require calibration.
    clearProcessedGraphs();

}


/*
=========================================================
SECTION 7: TIME-TO-POSITION CONVERSION
=========================================================

The user identifies the wheel's entry and exit times.

Average velocity is calculated using:

v = L / (t_exit - t_entry)

where:
L = force plate length in mm

Position is calculated using:

x(t) = v * (t - t_entry)

The resulting position is measured in millimeters.

The original timestamps remain unchanged.
=========================================================
*/


calibrateButton.addEventListener("click", calibratePosition);


function calibratePosition() {

    if (!activeRun) {

        alert("Upload and select an experimental run first.");

        return;

    }

    // Read the calibration parameters.
    const plateLength = Number(plateLengthInput.value);

    const entryTime = Number(entryTimeInput.value);

    const exitTime = Number(exitTimeInput.value);

    // Check that the calibration values are valid.
    if (
        !Number.isFinite(plateLength) ||
        plateLength <= 0 ||
        !Number.isFinite(entryTime) ||
        !Number.isFinite(exitTime) ||
        exitTime <= entryTime
    ) {

        alert("Please enter valid calibration values.");

        return;

    }

    // Calculate average wheel velocity across the plate.
    const velocity =
        plateLength / (exitTime - entryTime);

    // Store the calibration parameters.
    activeRun.entryTime = entryTime;

    activeRun.exitTime = exitTime;

    activeRun.velocity = velocity;

    // Convert each original timestamp into position.
    activeRun.position = activeRun.time.map(time => {

        return velocity * (time - entryTime);

    });

    // Display the calculated velocity.
    velocityOutput.textContent =
        "Average Velocity: " +
        velocity.toFixed(3) +
        " mm/s";

    // Redraw the force graph with position as the x-axis.
    drawRawForceGraph();

    // Recalculate processing if a filter was previously selected.
    applySelectedFilter();

}


/*
=========================================================
SECTION 8: MEDIAN FILTER
=========================================================

Purpose:
Reduce isolated spikes in the measurements.

Method:
For each sample, the filter takes a window of
neighboring measurements and calculates their median.

The median is less sensitive to isolated extreme values
than the arithmetic mean.

The original force array is not modified.
=========================================================
*/

function medianFilter(data, windowSize) {

    const result = [];

    const halfWindow = Math.floor(windowSize / 2);

    for (let i = 0; i < data.length; i++) {

        // Collect neighboring samples.
        const start = Math.max(0, i - halfWindow);

        const end = Math.min(
            data.length,
            i + halfWindow + 1
        );

        const window = data.slice(start, end);

        // Sort the neighboring measurements.
        const sorted = [...window].sort((a, b) => a - b);

        // Find the median value.
        const middle = Math.floor(sorted.length / 2);

        const median = sorted.length % 2 === 0
            ? (sorted[middle - 1] + sorted[middle]) / 2
            : sorted[middle];

        result.push(median);

    }

    return result;

}


/*
=========================================================
SECTION 9: SAVITZKY-GOLAY FILTER
=========================================================

Purpose:
Smooth experimental measurements while retaining
the shape of broader peaks and valleys.

Method:
A local quadratic polynomial is fitted to neighboring
samples around each point.

The polynomial is evaluated at the center sample.

This implementation uses a centered, uniformly spaced
sample window and a quadratic least-squares fit.

IMPORTANT:
An excessively large window can distort real features.
Compare the output against the original measurements.
=========================================================
*/

function savitzkyGolay(data, windowSize) {

    // A quadratic fit requires at least 3 points.
    if (windowSize < 3 || windowSize % 2 === 0) {
        throw new Error("Savitzky-Golay window must be odd and >= 3.");
    }

    const result = [];

    const half = Math.floor(windowSize / 2);

    for (let i = 0; i < data.length; i++) {

        // Use the available samples near the current point.
        const start = Math.max(0, i - half);

        const end = Math.min(data.length, i + half + 1);

        const window = data.slice(start, end);

        // The local x coordinates are centered on the current point.
        const xValues = [];

        for (let j = start; j < end; j++) {
            xValues.push(j - i);
        }

        /*
        Fit the polynomial:

        y = a + bx + cx²

        The fitted value at x = 0 is a.
        */

        let S0 = 0;
        let S1 = 0;
        let S2 = 0;
        let S3 = 0;
        let S4 = 0;

        let T0 = 0;
        let T1 = 0;
        let T2 = 0;

        for (let j = 0; j < window.length; j++) {

            const x = xValues[j];

            const y = window[j];

            const x2 = x * x;

            S0 += 1;
            S1 += x;
            S2 += x2;
            S3 += x2 * x;
            S4 += x2 * x2;

            T0 += y;
            T1 += x * y;
            T2 += x2 * y;

        }

        // Solve the three-equation least-squares system.
        const matrix = [
            [S0, S1, S2, T0],
            [S1, S2, S3, T1],
            [S2, S3, S4, T2]
        ];

        // Gaussian elimination.
        for (let col = 0; col < 3; col++) {

            let pivot = matrix[col][col];

            if (Math.abs(pivot) < 1e-12) {
                throw new Error("Polynomial fitting failed.");
            }

            for (let j = col; j < 4; j++) {
                matrix[col][j] /= pivot;
            }

            for (let row = 0; row < 3; row++) {

                if (row === col) {
                    continue;
                }

                const factor = matrix[row][col];

                for (let j = col; j < 4; j++) {

                    matrix[row][j] -=
                        factor * matrix[col][j];

                }

            }

        }

        // The intercept a is the fitted value at x = 0.
        result.push(matrix[0][3]);

    }

    return result;

}


/*
=========================================================
SECTION 10: BUTTERWORTH LOW-PASS FILTER
=========================================================

Purpose:
Reduce high-frequency fluctuations.

A second-order Butterworth low-pass filter is applied
in both forward and reverse directions to reduce
phase shifting.

IMPORTANT:
This implementation assumes uniformly spaced data.
The cutoff frequency must be below the Nyquist frequency.

The edge handling is approximate; inspect the beginning
and end of the filtered signal for artifacts.
=========================================================
*/

function butterworthFilter(data, cutoffFrequency, sampleRate) {

    if (
        cutoffFrequency <= 0 ||
        cutoffFrequency >= sampleRate / 2
    ) {

        throw new Error(
            "Cutoff frequency must be below the Nyquist frequency."
        );

    }

    // Calculate coefficients for a second-order low-pass filter.
    const K = Math.tan(Math.PI * cutoffFrequency / sampleRate);

    const norm = 1 / (1 + Math.SQRT2 * K + K * K);

    const b0 = K * K * norm;
    const b1 = 2 * b0;
    const b2 = b0;

    const a1 = 2 * (K * K - 1) * norm;
    const a2 = (1 - Math.SQRT2 * K + K * K) * norm;

    // Apply the filter in one direction.
    function filterForward(input) {

        const output = [];

        let x1 = input[0];
        let x2 = input[0];

        let y1 = input[0];
        let y2 = input[0];

        for (let i = 0; i < input.length; i++) {

            const x0 = input[i];

            const y0 =
                b0 * x0 +
                b1 * x1 +
                b2 * x2 -
                a1 * y1 -
                a2 * y2;

            output.push(y0);

            // Shift previous input and output samples.
            x2 = x1;
            x1 = x0;

            y2 = y1;
            y1 = y0;

        }

        return output;

    }

    // First pass: forward filtering.
    const forward = filterForward(data);

    // Second pass: reverse filtering.
    const reversed = [...forward].reverse();

    return filterForward(reversed).reverse();

}


/*
=========================================================
SECTION 11: FILTER SELECTION
=========================================================

Reads the user's selected filtering method and
applies the corresponding algorithm.

The filtered output is stored separately from rawForce.
=========================================================
*/


filterMethodInput.addEventListener("change", function () {

    currentFilter = filterMethodInput.value;

});


applyFilterButton.addEventListener("click", applySelectedFilter);


function applySelectedFilter() {

    if (!activeRun) {
        return;
    }

    if (!activeRun.position || activeRun.position.length === 0) {

        filterStatus.textContent =
            "Calibrate the run before applying a filter.";

        return;

    }

    const method = filterMethodInput.value;

    const windowSize = Number(windowSizeInput.value);

    const cutoff = Number(cutoffFrequencyInput.value);

    // Use a separate output array for filtering.
    let output;

    try {

        if (method === "none") {

            // Copy the original data without modifying it.
            output = [...activeRun.rawForce];

        } else if (method === "median") {

            output = medianFilter(
                activeRun.rawForce,
                windowSize
            );

        } else if (method === "savgol") {

            output = savitzkyGolay(
                activeRun.rawForce,
                windowSize
            );

        } else if (method === "butterworth") {

            // Estimate the sampling rate from timestamps.
            const sampleRate = estimateSampleRate(activeRun.time);

            output = butterworthFilter(
                activeRun.rawForce,
                cutoff,
                sampleRate
            );

        }

        // Save the processed force measurements.
        activeRun.filteredForce = output;

        filteredForce = output;

        // Calculate the derivative using position.
        derivative = calculateDerivative(
            activeRun.position,
            filteredForce
        );

        activeRun.derivative = derivative;

        // Update all graphs and validation results.
        drawForceGraph();

        drawDerivativeGraph();

        drawDerivativeStemGraph();

        validateFiltering();

        filterStatus.textContent =
            "Filter applied: " + method;

    } catch (error) {

        filterStatus.textContent =
            "Filtering error: " + error.message;

    }

}


/*
=========================================================
SECTION 12: SAMPLING RATE ESTIMATION
=========================================================

Sampling rate is measured in samples per second (Hz).

For uniformly sampled measurements:

f = 1 / average time interval

This function also checks whether the timestamps
are approximately uniformly spaced.
=========================================================
*/

function estimateSampleRate(time) {

    if (time.length < 2) {
        throw new Error("Not enough timestamps.");
    }

    const intervals = [];

    for (let i = 1; i < time.length; i++) {

        const interval = time[i] - time[i - 1];

        if (interval <= 0) {
            throw new Error("Timestamps must increase.");
        }

        intervals.push(interval);

    }

    const averageInterval =
        intervals.reduce((sum, value) => sum + value, 0) /
        intervals.length;

    const maximumDeviation = Math.max(
        ...intervals.map(value =>
            Math.abs(value - averageInterval)
        )
    );

    // Reject substantially nonuniform sampling.
    if (maximumDeviation / averageInterval > 0.01) {

        throw new Error(
            "Butterworth filtering requires approximately uniform timestamps."
        );

    }

    return 1 / averageInterval;

}


/*
=========================================================
SECTION 13: NUMERICAL DERIVATIVE
=========================================================

Calculates:

dF/dx

where:
F = normal force in newtons
x = position in millimeters

Therefore, derivative units are N/mm.

Central differences are used for interior points.

One-sided differences are used at the boundaries.
=========================================================
*/

function calculateDerivative(position, force) {

    if (position.length !== force.length) {
        throw new Error("Position and force arrays must match.");
    }

    const result = [];

    for (let i = 0; i < force.length; i++) {

        let derivativeValue;

        if (i === 0) {

            // Forward difference at the first point.
            derivativeValue =
                (force[i + 1] - force[i]) /
                (position[i + 1] - position[i]);

        } else if (i === force.length - 1) {

            // Backward difference at the last point.
            derivativeValue =
                (force[i] - force[i - 1]) /
                (position[i] - position[i - 1]);

        } else {

            // Central difference for interior points.
            derivativeValue =
                (force[i + 1] - force[i - 1]) /
                (position[i + 1] - position[i - 1]);

        }

        if (!Number.isFinite(derivativeValue)) {
            throw new Error("Invalid position spacing.");
        }

        result.push(derivativeValue);

    }

    return result;

}


/*
=========================================================
SECTION 14: RAW FORCE GRAPH
=========================================================

Displays the original normal force measurements.

The original data are shown before filtering.

If calibration has been completed, position is used
as the horizontal axis.
=========================================================
*/

function drawRawForceGraph() {

    if (!activeRun) {
        return;
    }

    const xValues = activeRun.position.length > 0
        ? activeRun.position
        : activeRun.time;

    const xTitle = activeRun.position.length > 0
        ? "Position (mm)"
        : "Time (s)";

    const graphData = [

        {
            x: xValues,

            y: activeRun.rawForce,

            type: "scatter",

            mode: "lines",

            name: "Original Normal Force",

            line: {
                color: "#e75480",
                width: 2
            }

        }

    ];

    const layout = {

        title: "Original Normal Force",

        xaxis: {
            title: xTitle
        },

        yaxis: {
            title: "Normal Force (N)"
        },

        hovermode: "closest"

    };

    Plotly.newPlot("forceGraph", graphData, layout, {
        responsive: true
    });

}


/*
=========================================================
SECTION 15: FORCE COMPARISON GRAPH
=========================================================

Displays both:
1. Original normal force.
2. Filtered normal force.

This allows direct visual comparison of the effect
of noise reduction.
=========================================================
*/

function drawForceGraph() {

    if (!activeRun || activeRun.position.length === 0) {
        return;
    }

    const graphData = [

        {
            x: activeRun.position,

            y: activeRun.rawForce,

            type: "scatter",

            mode: "lines",

            name: "Original Force",

            line: {
                color: "#e75480",
                width: 1.5
            }

        },

        {
            x: activeRun.position,

            y: activeRun.filteredForce,

            type: "scatter",

            mode: "lines",

            name: "Filtered Force",

            line: {
                color: "#f2a6bd",
                width: 2.5
            }

        }

    ];

    const layout = {

        title: "Normal Force vs. Position",

        xaxis: {
            title: "Position (mm)"
        },

        yaxis: {
            title: "Normal Force (N)"
        },

        hovermode: "x unified",

        legend: {
            orientation: "h"
        }

    };

    Plotly.newPlot("forceGraph", graphData, layout, {
        responsive: true
    });

}


/*
=========================================================
SECTION 16: DERIVATIVE LINE GRAPH
=========================================================

Displays the spatial derivative of filtered normal force.

The graph shows how quickly normal force changes
as the wheel moves across the force plate.
=========================================================
*/

function drawDerivativeGraph() {

    if (!activeRun || derivative.length === 0) {
        return;
    }

    const graphData = [

        {
            x: activeRun.position,

            y: derivative,

            type: "scatter",

            mode: "lines",

            name: "dF/dx",

            line: {
                color: "#2878d0",
                width: 2
            }

        }

    ];

    const layout = {

        title: "Derivative of Normal Force",

        xaxis: {
            title: "Position (mm)"
        },

        yaxis: {
            title: "dF/dx (N/mm)"
        },

        hovermode: "closest"

    };

    Plotly.newPlot(
        "derivativeGraph",
        graphData,
        layout,
        { responsive: true }
    );

}


/*
=========================================================
SECTION 17: DERIVATIVE STEM GRAPH
=========================================================

Creates a stem-style visualization.

Each derivative measurement is represented by a
vertical line extending from zero to its value.

This makes positive and negative changes easier to
identify than a continuous line alone.
=========================================================
*/

function drawDerivativeStemGraph() {

    if (!activeRun || derivative.length === 0) {
        return;
    }

    const graphData = [

        {
            x: activeRun.position,

            y: derivative,

            type: "scatter",

            mode: "markers",

            name: "Derivative Samples",

            marker: {
                color: "#2878d0",
                size: 4
            },

            // Draw a vertical stem from zero to each sample.
            error_y: {
                type: "data",
                symmetric: false,
                array: derivative.map(value => Math.max(0, value)),
                arrayminus: derivative.map(value => Math.max(0, -value)),
                visible: true,
                color: "#2878d0",
                thickness: 1,
                width: 0
            }

        }

    ];

    const layout = {

        title: "Derivative Stem Visualization",

        xaxis: {
            title: "Position (mm)"
        },

        yaxis: {
            title: "dF/dx (N/mm)",
            zeroline: true
        },

        hovermode: "closest"

    };

    Plotly.newPlot(
        "derivativeStemGraph",
        graphData,
        layout,
        { responsive: true }
    );

}


/*
=========================================================
SECTION 18: CLEAR PROCESSED GRAPHS
=========================================================

Removes old graphs when a new run is selected.
=========================================================
*/

function clearProcessedGraphs() {

    Plotly.purge("derivativeGraph");

    Plotly.purge("derivativeStemGraph");

    document.getElementById("validationOutput").innerHTML =
        "<p>Calibrate and filter this run to view results.</p>";

}


/*
=========================================================
SECTION 19: FILTER VALIDATION
=========================================================

Compares original and filtered data.

Metrics:
- Original maximum force.
- Filtered maximum force.
- Original minimum force.
- Filtered minimum force.
- Maximum-force difference.
- Minimum-force difference.
- Root mean square error (RMSE).

IMPORTANT:
A low RMSE does not prove that only noise was removed.
Filtering can alter genuine experimental features.

Validation should be used alongside visual inspection
and scientific reasoning.
=========================================================
*/

function validateFiltering() {

    if (!activeRun || filteredForce.length === 0) {
        return;
    }

    const raw = activeRun.rawForce;

    const filtered = activeRun.filteredForce;

    // Calculate maximum and minimum measurements.
    const rawMax = Math.max(...raw);

    const filteredMax = Math.max(...filtered);

    const rawMin = Math.min(...raw);

    const filteredMin = Math.min(...filtered);

    // Calculate differences in peak and minimum values.
    const maxDifference = filteredMax - rawMax;

    const minDifference = filteredMin - rawMin;

    // Calculate root mean square error.
    const squaredDifferences = raw.map((value, index) => {

        return Math.pow(value - filtered[index], 2);

    });

    const rmse = Math.sqrt(
        squaredDifferences.reduce((sum, value) => sum + value, 0) /
        squaredDifferences.length
    );

    // Calculate the maximum absolute pointwise change.
    const maximumChange = Math.max(
        ...raw.map((value, index) =>
            Math.abs(value - filtered[index])
        )
    );

    // Generate the validation report.
    const output = document.getElementById("validationOutput");

    output.innerHTML = `

        <p><strong>Original Maximum Force:</strong>
        ${rawMax.toFixed(4)} N</p>

        <p><strong>Filtered Maximum Force:</strong>
        ${filteredMax.toFixed(4)} N</p>

        <p><strong>Maximum Force Difference:</strong>
        ${maxDifference.toFixed(4)} N</p>

        <p><strong>Original Minimum Force:</strong>
        ${rawMin.toFixed(4)} N</p>

        <p><strong>Filtered Minimum Force:</strong>
        ${filteredMin.toFixed(4)} N</p>

        <p><strong>Minimum Force Difference:</strong>
        ${minDifference.toFixed(4)} N</p>

        <p><strong>RMSE:</strong>
        ${rmse.toFixed(4)} N</p>

        <p><strong>Maximum Pointwise Change:</strong>
        ${maximumChange.toFixed(4)} N</p>

        <p class="status">
        These metrics quantify differences between the
        original and filtered measurements. They do not
        establish that all removed variation was noise.
        </p>

    `;

}


/*
=========================================================
SECTION 20: CSV EXPORT
=========================================================

Exports a new CSV containing:

- Original timestamps.
- Original normal force.
- Converted position.
- Filtered normal force.
- Derivative.

The original measurements are preserved in the export.

The file is downloaded directly by the user's browser.
=========================================================
*/


exportButton.addEventListener("click", exportCSV);


function exportCSV() {

    if (!activeRun || activeRun.position.length === 0) {

        alert("Select and calibrate an experimental run first.");

        return;

    }

    if (activeRun.filteredForce.length === 0) {

        alert("Apply a filter before exporting.");

        return;

    }

    const rows = [

        [
            "Time (s)",
            "Position (mm)",
            "Original Normal Force (N)",
            "Filtered Normal Force (N)",
            "Derivative (N/mm)"
        ]

    ];

    // Add each experimental measurement to the CSV.
    for (let i = 0; i < activeRun.time.length; i++) {

        rows.push([

            activeRun.time[i],

            activeRun.position[i],

            activeRun.rawForce[i],

            activeRun.filteredForce[i],

            activeRun.derivative[i]

        ]);

    }

    // Convert the rows into CSV text.
    const csvContent = rows
        .map(row => row.join(","))
        .join("\n");

    // Create a downloadable file in the browser.
    const blob = new Blob(
        [csvContent],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        "rolling_friction_run_" +
        activeRun.runID +
        ".csv";

    document.body.appendChild(link);

    link.click();

    // Remove temporary download resources.
    document.body.removeChild(link);

    URL.revokeObjectURL(url);

}


/*
=========================================================
SECTION 21: INITIALIZATION
=========================================================

Sets up the initial website state.

The upload interface is ready, but no experimental
data are loaded until the user selects a file.
=========================================================
*/

console.log("USAYPT Rolling Friction Analyzer initialized.");
