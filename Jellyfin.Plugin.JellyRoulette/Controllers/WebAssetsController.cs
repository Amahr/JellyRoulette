using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.JellyRoulette.Controllers;

/// <summary>
/// Serves the plugin's embedded web assets (JS/CSS) from the assembly.
/// </summary>
/// <remarks>
/// Why a dedicated controller instead of <c>IHasWebPages</c>?
/// Because <c>IHasWebPages</c> feeds <c>/web/ConfigurationPage</c>, which is meant
/// for admin dashboard pages (its listing requires admin privileges).
/// The roulette is used by ALL users, so its assets are served here:
/// <list type="bullet">
///   <item><description><c>/JellyRoulette/loader.js</c> -> the small loader injected into <c>index.html</c>.</description></item>
///   <item><description><c>/JellyRoulette/roulette.js</c> -> the full roulette UI.</description></item>
///   <item><description><c>/JellyRoulette/roulette.css</c> -> the stylesheet.</description></item>
/// </list>
/// These endpoints are intentionally anonymous: they only serve public code/styles
/// (just like Jellyfin's own web assets, which load before sign-in).
/// Library data remains protected by <c>[Authorize]</c> on
/// <see cref="RandomMediaController"/>.
/// </remarks>
[ApiController]
[Route("JellyRoulette")]
public class WebAssetsController : ControllerBase
{
    /// <summary>
    /// Asset allowlist: keys are URL identifiers and values are the logical names
    /// of the embedded resources. Using an allowlist prevents arbitrary resource reads.
    /// </summary>
    private static readonly Dictionary<string, string> Assets = new(StringComparer.OrdinalIgnoreCase)
    {
        ["loader"] = "Jellyfin.Plugin.JellyRoulette.Web.roulette.loader.js",
        ["overlay"] = "Jellyfin.Plugin.JellyRoulette.Web.roulette.js",
        ["styles"] = "Jellyfin.Plugin.JellyRoulette.Web.roulette.css"
    };

    /// <summary>
    /// JS entry point injected by the middleware into <c>/web/index.html</c>.
    /// </summary>
    /// <param name="v">Version query parameter for browser cache busting.</param>
    /// <returns>The script as <c>application/javascript</c>.</returns>
    [HttpGet("loader.js")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetLoader([FromQuery] string? v = null)
        => ServeAsset("loader", "application/javascript; charset=utf-8", v);

    /// <summary>
    /// Full roulette UI (lazy-loaded when the user opens the roulette).
    /// </summary>
    /// <param name="v">Version query parameter for browser cache busting.</param>
    /// <returns>The script as <c>application/javascript</c>.</returns>
    [HttpGet("roulette.js")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetOverlayScript([FromQuery] string? v = null)
        => ServeAsset("overlay", "application/javascript; charset=utf-8", v);

    /// <summary>
    /// Roulette stylesheet.
    /// </summary>
    /// <param name="v">Version query parameter for browser cache busting.</param>
    /// <returns>The CSS as <c>text/css</c>.</returns>
    [HttpGet("roulette.css")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetStyles([FromQuery] string? v = null)
        => ServeAsset("styles", "text/css; charset=utf-8", v);

    /// <summary>
    /// Reads an embedded resource and returns it with its MIME type.
    /// </summary>
    private ActionResult ServeAsset(string key, string contentType, string? cacheBuster)
    {
        if (!Assets.TryGetValue(key, out var resourceName))
        {
            return NotFound();
        }

        var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName);
        if (stream is null)
        {
            // Should never happen: means the file was not embedded at build time.
            return NotFound($"Resource not found: {resourceName}");
        }

        // Plugin version as cache key: updating the plugin changes the URL
        // so the browser fetches the new copy without manual cache clearing.
        // We do not reflect unvalidated query parameters into HTTP headers.
        var version = Plugin.VersionString;

        Response.Headers.CacheControl = "public, max-age=300";
        Response.Headers["X-JellyRoulette-Version"] = version;

        return File(stream, contentType);
    }
}
