document.addEventListener("DOMContentLoaded", () => {
    const draftPreview = new URLSearchParams(window.location.search).get("previewDraft") === "1";
    let publishedLocally;
    let savedContent;
    try {
        publishedLocally =
            localStorage.getItem("chakala_portfolio_locally_published_v1") === "true";
        const storageKey = draftPreview
            ? "chakala_portfolio_draft_v1"
            : "chakala_portfolio_published_v1";
        savedContent = localStorage.getItem(storageKey);
    } catch (error) {
        console.error("Browser-local portfolio storage is unavailable.", error);
        return;
    }

    const activePath = window.location.pathname.replace(/\/$/, "") || "/";
    document.querySelectorAll(".nav-link").forEach((link) => {
        const linkPath = new URL(link.href, window.location.origin).pathname.replace(/\/$/, "") || "/";
        link.classList.toggle("active", linkPath === activePath);
    });

    if (!draftPreview && !publishedLocally) {
        return;
    }

    let profile;
    try {
        profile = JSON.parse(savedContent);
    } catch (error) {
        console.error("Could not read the browser-local portfolio content.", error);
        return;
    }
    if (!profile || !profile.person) {
        return;
    }

    const previewBanner = document.createElement("aside");
    previewBanner.className = "identity-local-banner";
    previewBanner.setAttribute("role", "status");
    previewBanner.textContent = draftPreview
        ? "Draft preview — visible only in this browser; the website and Google are unchanged."
        : "Browser-local published preview — visible only in this browser; the live website is unchanged.";
    document.body.prepend(previewBanner);

    const setText = (selector, value) => {
        if (typeof value !== "string") return;
        document.querySelectorAll(selector).forEach((element) => {
            element.textContent = value;
        });
    };

    setText("[data-person-name]", profile.person.name);
    setText("[data-person-headline]", profile.person.headline);
    setText("[data-person-supporting-title]", profile.person.supportingTitle);
    setText("[data-person-professional-identity]", profile.person.professionalIdentity);
    setText("[data-person-flagship]", profile.person.flagship);
    setText("[data-person-bio]", profile.person.bio);

    if (profile.person.image) {
        try {
            const profileImagePath = profile.person.image.startsWith("/")
                ? "/about-" + profile.person.image
                : profile.person.image;
            const imageUrl = new URL(profileImagePath, window.location.origin);
            if (imageUrl.origin === window.location.origin) {
                document.querySelectorAll("[data-profile-photo]").forEach((image) => {
                    image.src = imageUrl.pathname;
                    const source = image.closest("picture")?.querySelector("source");
                    if (source && imageUrl.pathname.endsWith(".webp")) {
                        source.srcset = imageUrl.pathname;
                    } else if (source) {
                        source.removeAttribute("srcset");
                    }
                    image.alt = profile.person.imageAlt || "Profile photo";
                });
            }
        } catch (error) {
            console.error("The local profile image path is invalid.", error);
        }
    }

    if (profile.person.imageLocalId && "indexedDB" in window) {
        const imageDatabaseRequest = indexedDB.open("ChakalaPortfolioLocal", 1);
        imageDatabaseRequest.onsuccess = () => {
            const database = imageDatabaseRequest.result;
            if (!database.objectStoreNames.contains("gallery")) {
                database.close();
                return;
            }
            const transaction = database.transaction("gallery", "readonly");
            const imageRequest = transaction
                .objectStore("gallery")
                .get(profile.person.imageLocalId);
            imageRequest.onsuccess = () => {
                const imageRecord = imageRequest.result;
                if (!imageRecord || imageRecord.approved !== true) return;
                const objectUrl = URL.createObjectURL(imageRecord.blob);
                document.querySelectorAll("[data-profile-photo]").forEach((image) => {
                    image.src = objectUrl;
                    image.alt = profile.person.imageAlt || imageRecord.alt || "Profile photo";
                    const source = image.closest("picture")?.querySelector("source");
                    if (source) source.removeAttribute("srcset");
                });
            };
            transaction.oncomplete = () => database.close();
            transaction.onerror = () => {
                database.close();
                console.error("Could not load the approved local profile image.", transaction.error);
            };
        };
        imageDatabaseRequest.onerror = () => {
            console.error("Could not open the local profile image store.", imageDatabaseRequest.error);
        };
    }

    function renderEmail(element) {
        element.replaceChildren();
        if (profile.person.showEmail && profile.person.email) {
            const label = document.createTextNode("Professional email: ");
            const link = document.createElement("a");
            link.href = `mailto:${profile.person.email}`;
            link.textContent = profile.person.email;
            element.append(label, link);
        } else {
            element.textContent = "Email is not publicly displayed.";
        }
    }

    document.querySelectorAll("[data-email-contact]").forEach(renderEmail);
    if (profile.person.showBirthday && profile.person.birthday) {
        const contactSection = document.querySelector("#contact .container, .identity-contact-card");
        if (contactSection && !contactSection.querySelector("[data-birthday-contact]")) {
            const birthday = document.createElement("p");
            birthday.className = "identity-private-field";
            birthday.dataset.birthdayContact = "";
            birthday.textContent = `Birthday: ${profile.person.birthday}`;
            contactSection.append(birthday);
        }
    }

    function safeExternalLink(value) {
        if (typeof value !== "string" || !value) return null;
        try {
            const url = new URL(value, window.location.origin);
            return url.protocol === "https:" ? url.href : null;
        } catch {
            return null;
        }
    }

    function renderProjectList(container) {
        if (!Array.isArray(profile.projects)) return;
        container.replaceChildren();
        profile.projects.forEach((project) => {
            const article = document.createElement("article");
            article.className = "identity-card";
            const eyebrow = document.createElement("p");
            eyebrow.className = "identity-overline";
            eyebrow.textContent = "Public repository";
            const heading = document.createElement("h2");
            const details = document.createElement("a");
            details.href = `/about-/projects/${encodeURIComponent(project.slug || "")}`;
            details.textContent = project.name || "Untitled project";
            heading.append(details);
            const description = document.createElement("p");
            description.textContent = project.description || "";
            const tags = document.createElement("ul");
            tags.className = "identity-tags";
            (Array.isArray(project.technologies) ? project.technologies : []).forEach((technology) => {
                const tag = document.createElement("li");
                tag.textContent = technology;
                tags.append(tag);
            });
            const status = document.createElement("p");
            status.className = "identity-status";
            status.textContent = `${project.status || "Completion status not provided."} Latest public push: ${project.lastPush || "Not recorded"}.`;
            const links = document.createElement("div");
            links.className = "identity-card-links";
            const sourceUrl = safeExternalLink(project.repository);
            if (sourceUrl) {
                const source = document.createElement("a");
                source.href = sourceUrl;
                source.target = "_blank";
                source.rel = "noopener noreferrer";
                source.textContent = "Source code";
                links.append(source);
            }
            const demoUrl = safeExternalLink(project.demo);
            if (demoUrl) {
                const demo = document.createElement("a");
                demo.href = demoUrl;
                demo.target = "_blank";
                demo.rel = "noopener noreferrer";
                demo.textContent = project.demoLabel || "Demo";
                links.append(demo);
            }
            article.append(eyebrow, heading, description, tags, status, links);
            container.append(article);
        });
    }

    function renderRecords(container, collection) {
        if (!Array.isArray(profile[collection])) return;
        container.replaceChildren();
        profile[collection].forEach((record) => {
            const article = document.createElement("article");
            article.className = "identity-card";
            const eyebrow = document.createElement("p");
            eyebrow.className = "identity-overline";
            eyebrow.textContent = record.date || record.issuer || "";
            const heading = document.createElement("h2");
            heading.textContent = record.title || "Untitled entry";
            const subtitle = document.createElement("p");
            subtitle.className = "identity-card-subtitle";
            subtitle.textContent = record.institution || record.issuer || "";
            const description = document.createElement("p");
            description.textContent = record.description || "";
            article.append(eyebrow, heading);
            if (subtitle.textContent) article.append(subtitle);
            article.append(description);
            if (safeExternalLink(record.url)) {
                const link = document.createElement("a");
                link.className = "identity-inline-link";
                link.href = safeExternalLink(record.url);
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.textContent = "View public profile link";
                article.append(link);
            }
            container.append(article);
        });
    }

    function renderSkills(container) {
        if (!Array.isArray(profile.skills)) return;
        container.replaceChildren();
        profile.skills.forEach((skillGroup) => {
            const card = document.createElement("article");
            card.className = "skill-category-card reveal active";
            const header = document.createElement("div");
            header.className = "category-header";
            const title = document.createElement("h3");
            title.className = "category-title";
            title.textContent = skillGroup.category || "Skills";
            header.append(title);
            const pills = document.createElement("div");
            pills.className = "skill-pills";
            (Array.isArray(skillGroup.items) ? skillGroup.items : []).forEach((item) => {
                const pill = document.createElement("span");
                pill.className = "skill-pill";
                pill.textContent = item;
                pills.append(pill);
            });
            card.append(header, pills);
            container.append(card);
        });
    }

    document.querySelectorAll("[data-project-list]").forEach(renderProjectList);
    document.querySelectorAll("[data-content-list]").forEach((container) => {
        renderRecords(container, container.dataset.contentList);
    });
    document.querySelectorAll("[data-skill-list]").forEach(renderSkills);
    document.querySelectorAll("[data-current-year]").forEach((element) => {
        element.textContent = String(new Date().getFullYear());
    });

    const projectSlug = window.location.pathname.match(/^\/projects\/([^/]+)$/)?.[1];
    if (projectSlug && Array.isArray(profile.projects)) {
        const project = profile.projects.find((item) => item.slug === projectSlug);
        if (project) {
            setText(".identity-page-header h1", project.name || "Project");
            setText(".identity-page-header .section-subtitle", project.description || "");
            const detail = document.querySelector("[data-project-detail]");
            if (detail) {
                const description = detail.querySelector("h2 + p");
                if (description) description.textContent = project.description || "";
                const status = detail.querySelector("h3:nth-of-type(2) + p");
                if (status) {
                    status.textContent = `${project.status || "Completion status not stated."} Latest public push: ${project.lastPush || "Not recorded"}.`;
                }
            }
        }
    }

    const schemaElement = document.querySelector('script[type="application/ld+json"]');
    if (schemaElement) {
        try {
            const schema = JSON.parse(schemaElement.textContent);
            const graph = Array.isArray(schema["@graph"]) ? schema["@graph"] : [schema];
            graph.forEach((item) => {
                if (item["@type"] === "Person") {
                    item.name = profile.person.name;
                    item.jobTitle = profile.person.professionalIdentity || profile.person.headline;
                    item.description = profile.person.bio;
                    if (profile.person.showEmail && profile.person.email) {
                        item.email = profile.person.email;
                    } else {
                        delete item.email;
                    }
                }
            });
            schemaElement.textContent = JSON.stringify(schema);
        } catch (error) {
            console.error("Could not update local structured-data preview.", error);
        }
    }

    const gallery = document.querySelector("[data-gallery]");
    if (gallery && "indexedDB" in window) {
        const request = indexedDB.open("ChakalaPortfolioLocal", 1);
        request.onsuccess = () => {
            const database = request.result;
            if (!database.objectStoreNames.contains("gallery")) {
                database.close();
                return;
            }
            const transaction = database.transaction("gallery", "readonly");
            const recordsRequest = transaction.objectStore("gallery").getAll();
            recordsRequest.onsuccess = () => {
                recordsRequest.result
                    .filter((record) => record.approved === true)
                    .forEach((record) => {
                        const figure = document.createElement("figure");
                        figure.className = "identity-gallery-item";
                        const image = document.createElement("img");
                        image.src = URL.createObjectURL(record.blob);
                        image.alt = record.alt || "";
                        image.title = record.title || "";
                        image.loading = "lazy";
                        image.decoding = "async";
                        const caption = document.createElement("figcaption");
                        caption.textContent = record.title || "Approved local image";
                        figure.append(image, caption);
                        gallery.append(figure);
                    });
            };
            transaction.oncomplete = () => database.close();
            transaction.onerror = () => {
                database.close();
                console.error("Could not load approved local gallery images.", transaction.error);
            };
        };
        request.onerror = () => console.error("Could not open the local image gallery.", request.error);
    }
});
