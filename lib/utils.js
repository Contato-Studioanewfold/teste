/**
 * Normalizes a string by removing accents and converting to lowercase.
 * Useful for search filters.
 */
export function stripAccents(s) {
    if (!s) return "";
    return s.toString()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

/**
 * Formats a phone number for APIs, ensuring it has the +55 prefix.
 * Strips all non-digit characters. If empty, returns empty.
 */
export function formatTel(tel) {
    if (!tel) return "";
    const digits = tel.replace(/\D/g, "");
    if (!digits) return "";
    // If it already starts with 55 and has a typical Brazilian length (12 or 13 digits like 5511999999999)
    if (digits.startsWith("55") && digits.length >= 12) {
        return `+${digits}`;
    }
    // Otherwise, assume it's a local number and prepend +55
    return `+55${digits}`;
}

/**
 * Ensures a URL starts with http:// or https://.
 * If not, prepends https://.
 */
export function formatLink(url) {
    if (!url) return "";
    const trimmed = url.trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

/**
 * Formats a name to show only the first name and the first surname, 
 * correctly handling Portuguese prepositions (da, de, do, das, dos, e).
 * 
 * Example: ("Ana Clara", "da Silva Moraes") -> "Ana Clara da Silva"
 */
export function getShortName(firstName, lastName) {
    if (!firstName) return lastName ? shortName(lastName) : "—";
    if (!lastName) return firstName;

    const preps = ["da", "de", "do", "das", "dos", "e"];
    const lastNameParts = lastName.trim().split(/\s+/);
    let firstSurname = "";

    for (let i = 0; i < lastNameParts.length; i++) {
        const part = lastNameParts[i];
        const isPrep = preps.includes(part.toLowerCase());
        firstSurname += (firstSurname ? " " : "") + part;
        if (!isPrep) break; // Stop after first non-preposition word
    }

    return `${firstName.trim()} ${firstSurname}`;
}

/**
 * Fallback for full name strings.
 */
export function shortName(fullName) {
    if (!fullName) return "—";
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 1) return fullName;

    const preps = ["da", "de", "do", "das", "dos", "e"];
    let result = parts[0];
    for (let i = 1; i < parts.length; i++) {
        const part = parts[i];
        const isPrep = preps.includes(part.toLowerCase());
        result += " " + part;
        if (!isPrep) break;
    }
    return result;
}
