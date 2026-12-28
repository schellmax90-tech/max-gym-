package com.maxgym.app

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class HealthConnectRepository(
    private val client: HealthConnectClient,
    private val grantedPermissions: Set<String>
) {
    private fun hasPermission(record: kotlin.reflect.KClass<out androidx.health.connect.client.records.Record>) =
        grantedPermissions.contains(HealthPermission.getReadPermission(record))

    suspend fun readDashboard(): JSONObject {
        val now = Instant.now()
        val zone = ZoneId.systemDefault()
        val dayStart = LocalDate.now(zone).atStartOfDay(zone).toInstant()
        val heartStart = now.minus(Duration.ofHours(24))

        val heartRecords = if (hasPermission(HeartRateRecord::class)) {
            client.readRecords(
                ReadRecordsRequest(
                    recordType = HeartRateRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(heartStart, now),
                    pageSize = 1000
                )
            ).records
        } else emptyList()

        val samples = heartRecords.flatMap { record ->
            record.samples.map { sample ->
                JSONObject()
                    .put("bpm", sample.beatsPerMinute)
                    .put("time", sample.time.toString())
                    .put("source", record.metadata.dataOrigin.packageName)
            }
        }.sortedBy { it.getString("time") }.takeLast(120)

        val latest = samples.lastOrNull()
        val sourcePackage = latest?.optString("source").orEmpty()
        val sourceLabel = if (sourcePackage.contains("shealth", ignoreCase = true)) {
            "Samsung Health"
        } else if (sourcePackage.isNotBlank()) {
            sourcePackage
        } else {
            "Health Connect"
        }

        val steps = if (hasPermission(StepsRecord::class)) {
            client.aggregate(
                AggregateRequest(
                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(dayStart, now)
                )
            )[StepsRecord.COUNT_TOTAL]
        } else null

        val activeCalories = if (hasPermission(ActiveCaloriesBurnedRecord::class)) {
            client.aggregate(
                AggregateRequest(
                    metrics = setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(dayStart, now)
                )
            )[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories
        } else null

        val sleepRecords = if (hasPermission(SleepSessionRecord::class)) {
            client.readRecords(
                ReadRecordsRequest(
                    recordType = SleepSessionRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(now.minus(Duration.ofHours(36)), now),
                    pageSize = 50
                )
            ).records.sortedByDescending { it.endTime }
        } else emptyList()

        val lastSleep = sleepRecords.firstOrNull()
        val sleepMinutes = lastSleep?.let {
            Duration.between(it.startTime, it.endTime).toMinutes().coerceAtLeast(0)
        }

        val exerciseRecords = if (hasPermission(ExerciseSessionRecord::class)) {
            client.readRecords(
                ReadRecordsRequest(
                    recordType = ExerciseSessionRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(dayStart, now),
                    pageSize = 50
                )
            ).records.sortedByDescending { it.startTime }
        } else emptyList()

        val sampleArray = JSONArray()
        samples.forEach { sampleArray.put(sample) }

        return JSONObject()
            .put("heartRateBpm", latest?.optLong("bpm") ?: JSONObject.NULL)
            .put("heartRateAt", latest?.optString("time") ?: JSONObject.NULL)
            .put("heartRateSource", sourceLabel)
            .put("heartRateSamples", sampleArray)
            .put("steps", steps ?: JSONObject.NULL)
            .put("activeCaloriesKcal", activeCalories ?: JSONObject.NULL)
            .put("sleepMinutes", sleepMinutes ?: JSONObject.NULL)
            .put("sleepStart", lastSleep?.startTime?.toString() ?: JSONObject.NULL)
            .put("sleepEnd", lastSleep?.endTime?.toString() ?: JSONObject.NULL)
            .put("exerciseSessionsCount", if (hasPermission(ExerciseSessionRecord::class)) exerciseRecords.size else JSONObject.NULL)
            .put("lastExerciseAt", exerciseRecords.firstOrNull()?.startTime?.toString() ?: JSONObject.NULL)
            .put("sourceLabel", sourceLabel)
            .put("lastUpdated", now.toString())
            .put("livePulseVerified", false)
    }
}
