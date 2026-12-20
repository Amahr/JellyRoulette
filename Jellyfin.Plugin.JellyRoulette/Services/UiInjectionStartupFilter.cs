using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.JellyRoulette.Services;

/// <summary>
/// Middleware that injects the JellyRoulette loader script into the Jellyfin web UI.
/// </summary>
/// <remarks>
/// <para><b>Historical context:</b></para>
/// <para>
/// In Jellyfin 10.8/10.9 plugins injected JavaScript via <c>[WebEntryPoint]</c>
/// and <c>IPluginPage.InsertAfter</c>. That mechanism no longer exists in
/// Jellyfin 12.x: the only public API remaining is <c>IHasWebPages</c>, which
/// serves standalone HTML pages for the admin dashboard
/// (<c>/web/ConfigurationPage?name=...</c>), not the main web client.
/// </para>
/// <para>
/// The modern approach is to intercept the <c>/web/index.html</c> response and
/// append a <c>&lt;script&gt;</c> tag before <c>&lt;/body&gt;</c>. This is
/// implemented with <see cref="IStartupFilter"/> (standard ASP.NET Core hosting)
/// for Jellyfin 12 (.NET 10) and <b>writes nothing to disk</b> (no broken
/// permissions in Docker).
/// </para>
/// <para>Safety rules enforced by this filter:</para>
/// <list type="bullet">
///   <item><description>Only touches GET requests to <c>/web</c>, <c>/web/</c>, or <c>/web/index.html</c>.</description></item>
///   <item><description>Idempotent: if the marker is already present, it does not inject again.</description></item>
///   <item><description>On any error, serves the original HTML untouched so it never breaks the web UI.</description></item>
///   <item><description>Can be disabled from the plugin settings.</description></item>
/// </list>
/// </remarks>
public sealed class UiInjectionStartupFilter : IStartupFilter
{
    /// <summary>Marker left in injected HTML to avoid duplicate script tags.</summary>
    private const string Marker = "<!--JellyRoulette:injected-->";

    private readonly ILogger<UiInjectionStartupFilter> _logger;
    private int _loggedOnce;

    /// <summary>
    /// Initializes a new instance of the <see cref="UiInjectionStartupFilter"/> class.
    /// </summary>
    /// <param name="logger">Server logger.</param>
    public UiInjectionStartupFilter(ILogger<UiInjectionStartupFilter> logger)
    {
        _logger = logger;
    }

    /// <inheritdoc />
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        return app =>
        {
            // Registered BEFORE the rest of the pipeline (next(app) at the end) so our
            // middleware is outermost: this lets us strip Accept-Encoding and ensure
            // the buffered response is plain text rather than gzip.
            app.Use(InvokeAsync);
            next(app);
        };
    }

    /// <summary>Middleware body.</summary>
    private async Task InvokeAsync(HttpContext context, Func<Task> nextMiddleware)
    {
        if (!IsWebIndexRequest(context.Request.Path.Value)
            || !HttpMethods.IsGet(context.Request.Method))
        {
            await nextMiddleware().ConfigureAwait(false);
            return;
        }

        // Only disable injection if the admin explicitly turned it off.
        // If the plugin hasn't finished loading yet (Instance == null), inject anyway.
        var configuration = Plugin.Instance?.Configuration;
        if (configuration is not null && !configuration.EnableUiInjection)
        {
            await nextMiddleware().ConfigureAwait(false);
            return;
        }

        // Strip compression and range headers so we can read and rewrite the HTML.
        context.Request.Headers.Remove("Accept-Encoding");
        context.Request.Headers.Remove("Range");
        context.Request.Headers.Remove("If-Range");

        var originalBody = context.Response.Body;
        using var buffer = new MemoryStream();
        context.Response.Body = buffer;

        try
        {
            await nextMiddleware().ConfigureAwait(false);
        }
        catch
        {
            // Restore the original stream and rethrow so Jellyfin's error handler handles downstream failures.
            context.Response.Body = originalBody;
            throw;
        }

        context.Response.Body = originalBody;
        buffer.Seek(0, SeekOrigin.Begin);

        var isHtml = context.Response.StatusCode == StatusCodes.Status200OK
            && (context.Response.ContentType?.Contains("text/html", StringComparison.OrdinalIgnoreCase) ?? false);

        if (!isHtml)
        {
            // 304 (Not Modified), redirects, or non-HTML responses -> pass through as-is.
            await buffer.CopyToAsync(originalBody).ConfigureAwait(false);
            return;
        }

        string html;
        using (var reader = new StreamReader(buffer, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, 1024, leaveOpen: true))
        {
            html = await reader.ReadToEndAsync().ConfigureAwait(false);
        }

        try
        {
            var bodyClose = html.LastIndexOf("</body>", StringComparison.OrdinalIgnoreCase);

            if (bodyClose >= 0 && !html.Contains(Marker, StringComparison.OrdinalIgnoreCase))
            {
                // PathBase respects subpath installations (e.g. /jellyfin/web/).
                var baseUrl = context.Request.PathBase.Value ?? string.Empty;
                var version = Plugin.VersionString;

                var snippet = new StringBuilder(256)
                    .Append(Marker)
                    .Append("<script defer src=\"")
                    .Append(baseUrl)
                    .Append("/JellyRoulette/loader.js?v=")
                    .Append(version)
                    .Append("\"></script>")
                    .ToString();

                html = string.Concat(html.AsSpan(0, bodyClose), snippet, "\n", html.AsSpan(bodyClose));

                if (Interlocked.Exchange(ref _loggedOnce, 1) == 0)
                {
                    _logger.LogInformation("JellyRoulette: script injected into web UI (v{Version}).", version);
                }
            }
        }
        catch (Exception ex)
        {
            // Never break index.html: fall back to the original HTML on any error.
            _logger.LogWarning(ex, "JellyRoulette: failed to inject script (serving original HTML).");
        }

        var bytes = Encoding.UTF8.GetBytes(html);
        context.Response.ContentType = "text/html; charset=utf-8";
        context.Response.ContentLength = bytes.Length;

        // Content changed, so static file validators are no longer valid.
        context.Response.Headers.Remove("ETag");
        context.Response.Headers.Remove("Last-Modified");
        context.Response.Headers.Remove("Accept-Ranges");

        await originalBody.WriteAsync(bytes).ConfigureAwait(false);
    }

    /// <summary>
    /// Detects the web shell request, including when Jellyfin is hosted under a path prefix.
    /// </summary>
    private static bool IsWebIndexRequest(string? path)
    {
        if (string.IsNullOrEmpty(path))
        {
            return false;
        }

        return path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase)
            || path.Equals("/web", StringComparison.OrdinalIgnoreCase);
    }
}
