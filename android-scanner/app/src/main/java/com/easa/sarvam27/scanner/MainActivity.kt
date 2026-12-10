package com.easa.sarvam27.scanner

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.FlashlightOff
import androidx.compose.material.icons.filled.FlashlightOn
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import kotlinx.coroutines.launch
import java.util.concurrent.Executors

private val Obsidian = Color(0xFF09090F)
private val CardBg = Color(0xFF11111B)
private val AcidLime = Color(0xFFD7FF3F)
private val HotPink = Color(0xFFFF287B)
private val ElectricPurple = Color(0xFF7938FF)
private val Cream = Color(0xFFFFF4E4)
private val Muted = Color(0xFFB6AEBD)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = AcidLime,
                    onPrimary = Obsidian,
                    secondary = HotPink,
                    background = Obsidian,
                    surface = CardBg,
                    onBackground = Cream,
                    onSurface = Cream
                )
            ) {
                Surface(modifier = Modifier.fillMaxSize(), color = Obsidian) {
                    SarvamScannerApp()
                }
            }
        }
    }
}

@Composable
fun SarvamScannerApp() {
    var serverUrl by remember { mutableStateOf("http://10.0.2.2:3001") }
    var username by remember { mutableStateOf("admin") }
    var password by remember { mutableStateOf("") }
    var loggedInUser by remember { mutableStateOf<String?>(null) }
    var offlineMode by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }
    var signingIn by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    if (loggedInUser == null && !offlineMode) {
        LoginScreen(
            serverUrl = serverUrl,
            onServerUrlChange = { serverUrl = it },
            username = username,
            onUsernameChange = { username = it },
            password = password,
            onPasswordChange = { password = it },
            authError = authError,
            signingIn = signingIn,
            onSignIn = {
                scope.launch {
                    signingIn = true
                    authError = null
                    when (val res = SarvamApiClient.login(serverUrl, username, password)) {
                        is ApiOutcome.Success -> {
                            loggedInUser = res.data
                            password = ""
                        }
                        is ApiOutcome.Failure -> authError = res.message
                    }
                    signingIn = false
                }
            },
            onOfflineMode = {
                offlineMode = true
                authError = null
            }
        )
    } else {
        ScannerScreen(
            serverUrl = serverUrl,
            organizerName = loggedInUser ?: "Offline Mode",
            offlineMode = offlineMode,
            onLogout = {
                SarvamApiClient.logout()
                loggedInUser = null
                offlineMode = false
            }
        )
    }
}

@Composable
private fun LoginScreen(
    serverUrl: String,
    onServerUrlChange: (String) -> Unit,
    username: String,
    onUsernameChange: (String) -> Unit,
    password: String,
    onPasswordChange: (String) -> Unit,
    authError: String?,
    signingIn: Boolean,
    onSignIn: () -> Unit,
    onOfflineMode: () -> Unit
) {
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = AcidLime,
        unfocusedBorderColor = Cream.copy(alpha = 0.25f),
        focusedTextColor = Cream,
        unfocusedTextColor = Cream,
        focusedLabelColor = AcidLime,
        unfocusedLabelColor = Muted
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text(
            text = "SARVAM 2027 · EASA",
            color = AcidLime,
            fontFamily = FontFamily.Monospace,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = "Pass QR Scanner",
            color = Cream,
            fontSize = 30.sp,
            fontWeight = FontWeight.ExtraBold
        )
        Text(
            text = "Connect to the festival server to verify passes live and record atrium check-ins.",
            color = Muted,
            fontSize = 14.sp,
            modifier = Modifier.padding(top = 6.dp, bottom = 24.dp)
        )

        OutlinedTextField(
            value = serverUrl,
            onValueChange = onServerUrlChange,
            label = { Text("Server URL (e.g. http://192.168.1.50:3001)") },
            singleLine = true,
            colors = fieldColors,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(14.dp))

        OutlinedTextField(
            value = username,
            onValueChange = onUsernameChange,
            label = { Text("Organizer Username") },
            singleLine = true,
            colors = fieldColors,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(14.dp))

        OutlinedTextField(
            value = password,
            onValueChange = onPasswordChange,
            label = { Text("Password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            colors = fieldColors,
            modifier = Modifier.fillMaxWidth()
        )

        if (authError != null) {
            Text(
                text = authError,
                color = HotPink,
                fontSize = 13.sp,
                modifier = Modifier.padding(top = 12.dp)
            )
        }

        Spacer(Modifier.height(22.dp))
        Button(
            onClick = onSignIn,
            enabled = !signingIn && serverUrl.isNotBlank() && username.isNotBlank() && password.isNotBlank(),
            colors = ButtonDefaults.buttonColors(containerColor = AcidLime, contentColor = Obsidian),
            shape = RoundedCornerShape(6.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(50.dp)
        ) {
            if (signingIn) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Obsidian)
            } else {
                Text("SIGN IN TO SERVER", fontWeight = FontWeight.ExtraBold)
            }
        }

        Spacer(Modifier.height(12.dp))
        OutlinedButton(
            onClick = onOfflineMode,
            border = BorderStroke(1.dp, Cream.copy(alpha = 0.25f)),
            shape = RoundedCornerShape(6.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp)
        ) {
            Text("USE OFFLINE QR DECODE MODE", color = Cream, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun ScannerScreen(
    serverUrl: String,
    organizerName: String,
    offlineMode: Boolean,
    onLogout: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasCameraPermission = granted
    }

    LaunchedEffect(Unit) {
        if (!hasCameraPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    var torchEnabled by remember { mutableStateOf(false) }
    var manualCode by remember { mutableStateOf("") }
    var activePass by remember { mutableStateOf<PassRecord?>(null) }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var lastRawScanned by remember { mutableStateOf("") }
    var lastScanTime by remember { mutableStateOf(0L) }

    fun handleScannedQr(rawValue: String) {
        val now = System.currentTimeMillis()
        if (rawValue == lastRawScanned && now - lastScanTime < 3000L) return
        lastRawScanned = rawValue
        lastScanTime = now

        val parsed = SarvamApiClient.parseQrPayload(rawValue)
        if (parsed == null) {
            errorMessage = "Unrecognized QR code. Expected SARVAM 2027 pass QR."
            return
        }

        manualCode = parsed.registrationCode
        errorMessage = null
        statusMessage = null

        if (offlineMode) {
            activePass = parsed
            return
        }

        scope.launch {
            busy = true
            when (val res = SarvamApiClient.verifyPass(serverUrl, parsed.registrationCode)) {
                is ApiOutcome.Success -> activePass = res.data
                is ApiOutcome.Failure -> {
                    activePass = parsed
                    errorMessage = res.message
                }
            }
            busy = false
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "SARVAM 27 · ${organizerName.uppercase()}",
                    color = AcidLime,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "Atrium QR Scanner",
                    color = Cream,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.ExtraBold
                )
            }
            Row {
                IconButton(onClick = { torchEnabled = !torchEnabled }) {
                    Icon(
                        imageVector = if (torchEnabled) Icons.Default.FlashlightOn else Icons.Default.FlashlightOff,
                        contentDescription = "Toggle Flashlight",
                        tint = if (torchEnabled) AcidLime else Muted
                    )
                }
                IconButton(onClick = onLogout) {
                    Icon(
                        imageVector = Icons.Default.Logout,
                        contentDescription = "Exit",
                        tint = HotPink
                    )
                }
            }
        }

        Spacer(Modifier.height(12.dp))

        // CameraX Preview Box
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(260.dp)
                .border(1.5.dp, AcidLime.copy(alpha = 0.6f), RoundedCornerShape(10.dp))
                .background(CardBg, RoundedCornerShape(10.dp)),
            contentAlignment = Alignment.Center
        ) {
            if (hasCameraPermission) {
                QrCameraPreview(
                    torchEnabled = torchEnabled,
                    onQrDetected = { handleScannedQr(it) }
                )
                Box(
                    modifier = Modifier
                        .size(170.dp)
                        .border(2.dp, AcidLime, RoundedCornerShape(8.dp))
                )
            } else {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(Icons.Default.QrCodeScanner, contentDescription = null, tint = AcidLime)
                    Spacer(Modifier.height(8.dp))
                    Text("Camera permission needed to scan passes", color = Muted, fontSize = 13.sp)
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) },
                        colors = ButtonDefaults.buttonColors(containerColor = AcidLime, contentColor = Obsidian)
                    ) {
                        Text("Grant Camera Permission")
                    }
                }
            }
        }

        Spacer(Modifier.height(12.dp))

        // Manual Pass Lookup Row
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = manualCode,
                onValueChange = { manualCode = it.uppercase() },
                label = { Text("Pass Code (SRV27-...)") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = { handleScannedQr(manualCode) },
                enabled = !busy && manualCode.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = ElectricPurple, contentColor = Cream),
                shape = RoundedCornerShape(6.dp),
                modifier = Modifier.height(54.dp)
            ) {
                Icon(Icons.Default.Search, contentDescription = "Verify")
            }
        }

        if (busy) {
            Row(
                modifier = Modifier.padding(top = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CircularProgressIndicator(modifier = Modifier.size(18.dp), color = AcidLime)
                Text("Contacting SARVAM 2027 server...", color = Muted, fontSize = 13.sp)
            }
        }

        if (errorMessage != null) {
            Card(
                colors = CardDefaults.cardColors(containerColor = HotPink.copy(alpha = 0.16f)),
                border = BorderStroke(1.dp, HotPink),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp)
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Default.Warning, contentDescription = null, tint = HotPink)
                    Text(errorMessage!!, color = Cream, fontSize = 13.sp)
                }
            }
        }

        if (statusMessage != null) {
            Card(
                colors = CardDefaults.cardColors(containerColor = AcidLime.copy(alpha = 0.16f)),
                border = BorderStroke(1.dp, AcidLime),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp)
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = AcidLime)
                    Text(statusMessage!!, color = Cream, fontSize = 13.sp)
                }
            }
        }

        activePass?.let { pass ->
            Spacer(Modifier.height(14.dp))
            Card(
                colors = CardDefaults.cardColors(containerColor = CardBg),
                border = BorderStroke(
                    1.dp,
                    if (pass.checkedInAt != null) HotPink else AcidLime
                ),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = pass.registrationCode,
                            color = AcidLime,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                        Text(
                            text = when {
                                pass.isOfflineDecode -> "OFFLINE QR"
                                pass.checkedInAt != null -> "CHECKED IN"
                                else -> "VALID PASS"
                            },
                            color = if (pass.checkedInAt != null) HotPink else AcidLime,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    Spacer(Modifier.height(10.dp))
                    Text(pass.studentName, color = Cream, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                    Text(pass.collegeName, color = Muted, fontSize = 13.sp)
                    if (pass.department.isNotBlank()) {
                        Text("${pass.department} · ${pass.yearOfStudy}", color = Muted, fontSize = 12.sp)
                    }

                    Spacer(Modifier.height(10.dp))
                    Text(pass.eventTitle, color = AcidLime, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                    if (pass.teamName != null) {
                        Text("Team: ${pass.teamName} (${pass.teamCount} members)", color = Cream, fontSize = 13.sp)
                    }
                    Text(
                        text = buildString {
                            append(pass.paymentStatus)
                            if (!pass.paymentMethod.isNullOrBlank()) append(" · ${pass.paymentMethod}")
                            if (!pass.paymentReference.isNullOrBlank()) append(" (${pass.paymentReference})")
                        },
                        color = HotPink,
                        fontSize = 12.sp
                    )

                    if (!offlineMode && !pass.isOfflineDecode) {
                        Spacer(Modifier.height(14.dp))
                        Button(
                            onClick = {
                                scope.launch {
                                    busy = true
                                    errorMessage = null
                                    when (val res = SarvamApiClient.checkInPass(serverUrl, pass.registrationCode)) {
                                        is ApiOutcome.Success -> {
                                            val (already, updated) = res.data
                                            activePass = updated
                                            statusMessage = if (already) {
                                                "Pass already checked in previously."
                                            } else {
                                                "Check-in confirmed for ${updated.studentName}!"
                                            }
                                        }
                                        is ApiOutcome.Failure -> errorMessage = res.message
                                    }
                                    busy = false
                                }
                            },
                            enabled = !busy && pass.checkedInAt == null,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = AcidLime,
                                contentColor = Obsidian
                            ),
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp)
                        ) {
                            Text(
                                text = if (pass.checkedInAt != null) {
                                    "CHECKED IN BY ${pass.checkedInBy ?: "ORGANIZER"}"
                                } else {
                                    "CONFIRM ATRIUM CHECK-IN"
                                },
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun QrCameraPreview(
    torchEnabled: Boolean,
    onQrDetected: (String) -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val executor = remember { Executors.newSingleThreadExecutor() }
    var camera by remember { mutableStateOf<Camera?>(null) }

    LaunchedEffect(torchEnabled, camera) {
        camera?.cameraControl?.enableTorch(torchEnabled)
    }

    DisposableEffect(Unit) {
        onDispose { executor.shutdown() }
    }

    AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { ctx ->
            val previewView = PreviewView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }

            val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
            cameraProviderFuture.addListener({
                val provider = cameraProviderFuture.get()
                val preview = Preview.Builder().build().also {
                    it.setSurfaceProvider(previewView.surfaceProvider)
                }

                val scanner = BarcodeScanning.getClient(
                    BarcodeScannerOptions.Builder()
                        .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
                        .build()
                )

                val analysis = ImageAnalysis.Builder()
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build()

                analysis.setAnalyzer(executor) { imageProxy ->
                    processImageProxy(scanner, imageProxy, onQrDetected)
                }

                runCatching {
                    provider.unbindAll()
                    camera = provider.bindToLifecycle(
                        lifecycleOwner,
                        CameraSelector.DEFAULT_BACK_CAMERA,
                        preview,
                        analysis
                    )
                }
            }, ContextCompat.getMainExecutor(ctx))

            previewView
        }
    )
}

@androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
private fun processImageProxy(
    scanner: com.google.mlkit.vision.barcode.BarcodeScanner,
    imageProxy: ImageProxy,
    onQrDetected: (String) -> Unit
) {
    val mediaImage = imageProxy.image
    if (mediaImage == null) {
        imageProxy.close()
        return
    }
    val image = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
    scanner.process(image)
        .addOnSuccessListener { barcodes ->
            val raw = barcodes.firstOrNull()?.rawValue
            if (!raw.isNullOrBlank()) {
                onQrDetected(raw)
            }
        }
        .addOnCompleteListener {
            imageProxy.close()
        }
}
