const GITHUB_TOKEN = ""; 

function updateProgress(curr, total, txt) {
    const progress = document.getElementById("progress");
    const progressText = document.getElementById("progress-text");
    progress.value = curr / total;
    progress.max = 1;
    progressText.textContent = txt || `Progress: ${curr} / ${total}`;
}

function doProgressTimer(n) {
    let current = 0;
    updateProgress(0, n, "départ");
    const interval = setInterval(() => {
        current++;
        updateProgress(current, n, current === Math.floor(n / 2) ? "moitié" : "");
        if (current === n) {
            updateProgress(n, n, "fini !");
            clearInterval(interval);
        }
    }, 1000);
}

async function handleRateLimit(response) {
    const remaining = parseInt(response.headers.get("X-RateLimit-Remaining") || "0");
    const resetTime = parseInt(response.headers.get("X-RateLimit-Reset") || "0");
    console.log(`Rate limit remaining: ${remaining}, Reset time: ${new Date(resetTime * 1000).toLocaleString()}`);
    if (remaining === 0 && resetTime > Date.now() / 1000) {
        const waitTime = (resetTime - Date.now() / 1000) * 1000 + 1000;
        console.warn(`Rate limit atteint. Attente de ${Math.round(waitTime / 1000)}s...`);
        updateProgress(0, 1, `Rate limit: attente ${Math.round(waitTime / 1000)}s...`);
        await new Promise((resolve) => setTimeout(resolve, waitTime));
    }
}

async function checkLinkAlive(link) {
    const urlParts = link.url.split("/");
    link.full_name = `${urlParts[3]}/${urlParts[4]}`;
    link.originalStars = link.stars; 

    const headers = {
        Authorization: `token ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github.v3+json",
    };

    try {
        const response = await fetch(`https://api.github.com/repos/${link.full_name}`, { headers });
        await handleRateLimit(response);
        link.status = response.status;
        link.statusText = response.statusText;

        if (response.ok) {
            const data = await response.json();
            link.description = data.description || "No description";
            link.stargazersCount = data.stargazers_count; 
            link.updatedAt = data.updated_at;
        } else if (response.status === 404) {
            link.description = "Repository not found";
            link.stargazersCount = null;
            link.updatedAt = null;
        } else {
            link.description = `Error: ${response.statusText}`;
            link.stargazersCount = null;
            link.updatedAt = null;
        }
        return link;
    } catch (error) {
        link.status = "error";
        link.statusText = error.message;
        link.description = "Error checking repository";
        link.stargazersCount = null;
        link.updatedAt = null;
        return link;
    }
}

function progressLinks(promises) {
    const total = promises.length;
    let current = 0;
    return promises.map((promise) =>
        promise.then((result) => {
            current++;
            updateProgress(current, total, `Progress: ${current} / ${total}`);
            return result;
        })
    );
}

async function downloadAndCheck() {
    const fileSelector = document.getElementById("file-selector");
    const fileUrl = fileSelector.value;
    const outputDiv = document.getElementById("output");

    outputDiv.innerHTML = "";
    updateProgress(0, 1, "Downloading...");

    try {
        const response = await fetch(fileUrl);
        if (!response.ok) throw new Error(`Download failed: ${response.status}`);
        const data = await response.json();

        const promises = data.map((link) => checkLinkAlive(link));
        const wrappedPromises = progressLinks(promises);
        const results = await Promise.all(wrappedPromises);

        updateProgress(results.length, results.length, "Done!");
        displayResults(results);
    } catch (error) {
        outputDiv.innerHTML = `<div class="has-text-danger">Error: ${error.message}</div>`;
        updateProgress(0, 1);
    }
}

function displayResults(projects) {
    const outputDiv = document.getElementById("output");
    let html = "";
    projects.forEach((project) => {
        const statusClass = project.status === 200 ? "has-text-success" : "has-text-danger";
        const statusText = project.status === 200 ? "OK" : (project.status || "KO");
        const starsCurrent = project.stargazersCount !== null ? project.stargazersCount : "N/A";
        const starsDelta = project.stargazersCount !== null ? project.stargazersCount - project.originalStars : "N/A";
        const lastUpdated = project.updatedAt ? new Date(project.updatedAt).toLocaleDateString() : "N/A";
        html += `
            <div class="box mb-2">
                <span class="${statusClass}">[${statusText}]</span>
                <a href="${project.url}" target="_blank" rel="noopener noreferrer" class="ml-2">${project.full_name}</a>
                <span class="ml-2">${project.description || "No description"}</span>
                <div class="is-size-7 has-text-grey">
                     Stars: ${starsCurrent} (was ${project.originalStars}, delta: ${starsDelta})
                </div>
            </div>
        `;
    });
    outputDiv.innerHTML = html;
}

document.getElementById("check-button").addEventListener("click", downloadAndCheck);